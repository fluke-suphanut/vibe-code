-- 02 settings: admin commands for sites, locations and users. Every change goes through one of
-- these functions so it is always audited with actor, time, reason and before/after.

-- ---------------------------------------------------------------------------
-- Writes only through command functions (ticket 01 let admins write these tables directly,
-- which would bypass the audit log).
-- ---------------------------------------------------------------------------

revoke insert, update, delete on public.sites, public.locations, public.app_users, public.user_roles, public.user_sites
  from authenticated;

drop policy sites_admin_insert on public.sites;
drop policy sites_admin_update on public.sites;
drop policy locations_admin_insert on public.locations;
drop policy locations_admin_update on public.locations;
drop policy app_users_admin_write on public.app_users;
drop policy user_roles_admin_write on public.user_roles;
drop policy user_sites_admin_write on public.user_sites;

-- ---------------------------------------------------------------------------
-- Internal helpers
-- ---------------------------------------------------------------------------

create function app.require_reason(p_reason text) returns text
language plpgsql immutable set search_path = ''
as $$
begin
  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;
  return btrim(p_reason);
end $$;

create function app.require_name(p_name text) returns text
language plpgsql immutable set search_path = ''
as $$
begin
  if p_name is null or btrim(p_name) = '' then
    raise exception 'name_required' using errcode = 'P0001';
  end if;
  return btrim(p_name);
end $$;

-- Natural codes are stable keys: upper-case letters, digits and dashes.
create function app.normalize_code(p_code text) returns text
language plpgsql immutable set search_path = ''
as $$
declare
  v_code text := upper(btrim(coalesce(p_code, '')));
begin
  if v_code !~ '^[A-Z0-9][A-Z0-9-]{0,31}$' then
    raise exception 'invalid_code' using errcode = 'P0001';
  end if;
  return v_code;
end $$;

create function app.require_timezone(p_timezone text) returns text
language plpgsql stable set search_path = ''
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_timezone) then
    raise exception 'invalid_timezone' using errcode = 'P0001';
  end if;
  return p_timezone;
end $$;

-- Audit snapshot of a user: profile, roles and site codes, in a stable order.
create function app.user_snapshot(p_user_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'code', u.code,
    'email', u.email,
    'name_th', u.name_th,
    'all_sites', u.all_sites,
    'is_active', u.is_active,
    'roles', coalesce((select jsonb_agg(r.role order by r.role) from public.user_roles r where r.user_id = u.id), '[]'),
    'sites', coalesce((select jsonb_agg(s.code order by s.code)
                         from public.user_sites us join public.sites s on s.id = us.site_id
                        where us.user_id = u.id), '[]')
  )
  from public.app_users u where u.id = p_user_id
$$;

-- Replace a user's roles and site memberships after validating them.
create function app.set_user_access(
  p_user_id uuid, p_roles public.app_role[], p_all_sites boolean, p_site_ids uuid[]
) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if coalesce(cardinality(p_roles), 0) = 0 then
    raise exception 'roles_required' using errcode = 'P0001';
  end if;
  if not p_all_sites and coalesce(cardinality(p_site_ids), 0) = 0 then
    raise exception 'sites_required' using errcode = 'P0001';
  end if;
  if not p_all_sites and exists (
    select 1 from unnest(p_site_ids) x(id) where not exists (select 1 from public.sites s where s.id = x.id)
  ) then
    raise exception 'not_found' using errcode = 'P0001', hint = 'unknown site';
  end if;

  delete from public.user_roles where user_id = p_user_id and role <> all (p_roles);
  insert into public.user_roles (user_id, role)
    select p_user_id, r from unnest(p_roles) r on conflict do nothing;

  update public.app_users set all_sites = p_all_sites where id = p_user_id;
  if p_all_sites then
    delete from public.user_sites where user_id = p_user_id;
  else
    delete from public.user_sites where user_id = p_user_id and site_id <> all (p_site_ids);
    insert into public.user_sites (user_id, site_id)
      select p_user_id, s from unnest(p_site_ids) s on conflict do nothing;
  end if;
end $$;

revoke all on function app.require_reason(text), app.require_name(text), app.normalize_code(text),
  app.require_timezone(text), app.user_snapshot(uuid), app.set_user_access(uuid, public.app_role[], boolean, uuid[])
  from public;
grant execute on function app.require_reason(text), app.require_name(text), app.normalize_code(text),
  app.require_timezone(text) to authenticated, service_role;
-- user_snapshot and set_user_access bypass RLS; only the command functions below (as owner) call them.
grant execute on function app.user_snapshot(uuid), app.set_user_access(uuid, public.app_role[], boolean, uuid[])
  to service_role;

-- ---------------------------------------------------------------------------
-- Sites
-- ---------------------------------------------------------------------------

create function public.create_site(
  p_code text, p_type public.site_type, p_name_th text, p_timezone text, p_is_pilot boolean, p_reason text
) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_reason text;
  v_site public.sites;
begin
  perform app.require_role(array['admin']::public.app_role[]);
  v_reason := app.require_reason(p_reason);

  begin
    insert into public.sites (code, type, name_th, timezone, is_pilot, created_at)
    values (app.normalize_code(p_code), p_type, app.require_name(p_name_th),
            app.require_timezone(coalesce(nullif(btrim(p_timezone), ''), 'Asia/Bangkok')),
            coalesce(p_is_pilot, false), app.now())
    returning * into v_site;
  exception when unique_violation then
    if sqlerrm like '%sites_one_central%' then
      raise exception 'central_site_exists' using errcode = 'P0001';
    end if;
    raise exception 'duplicate_code' using errcode = 'P0001';
  end;

  perform app.audit('create', 'site', v_site.id::text, v_reason, null, to_jsonb(v_site));
  return v_site.id;
end $$;

-- Code and type are stable keys and cannot change; deactivate instead of deleting.
create function public.update_site(
  p_site_id uuid, p_name_th text, p_timezone text, p_is_pilot boolean, p_is_active boolean, p_reason text
) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_reason text;
  v_before public.sites;
  v_after public.sites;
begin
  perform app.require_role(array['admin']::public.app_role[]);
  v_reason := app.require_reason(p_reason);

  select * into v_before from public.sites where id = p_site_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  update public.sites
     set name_th = app.require_name(p_name_th),
         timezone = app.require_timezone(coalesce(nullif(btrim(p_timezone), ''), v_before.timezone)),
         is_pilot = coalesce(p_is_pilot, is_pilot),
         is_active = coalesce(p_is_active, is_active)
   where id = p_site_id
  returning * into v_after;

  perform app.audit('update', 'site', p_site_id::text, v_reason, to_jsonb(v_before), to_jsonb(v_after));
end $$;

-- Only a site nothing refers to (locations, members, stock, documents) can be deleted.
create function public.delete_site(p_site_id uuid, p_reason text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_reason text;
  v_before public.sites;
begin
  perform app.require_role(array['admin']::public.app_role[]);
  v_reason := app.require_reason(p_reason);

  select * into v_before from public.sites where id = p_site_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  begin
    delete from public.sites where id = p_site_id;
  exception when foreign_key_violation then
    raise exception 'site_in_use' using errcode = 'P0001';
  end;

  perform app.audit('delete', 'site', p_site_id::text, v_reason, to_jsonb(v_before), null);
end $$;

-- ---------------------------------------------------------------------------
-- Locations
-- ---------------------------------------------------------------------------

create function public.create_location(p_site_id uuid, p_code text, p_name_th text, p_reason text) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_reason text;
  v_location public.locations;
begin
  perform app.require_role(array['admin']::public.app_role[]);
  v_reason := app.require_reason(p_reason);
  if not exists (select 1 from public.sites where id = p_site_id) then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  begin
    insert into public.locations (site_id, code, name_th, created_at)
    values (p_site_id, app.normalize_code(p_code), app.require_name(p_name_th), app.now())
    returning * into v_location;
  exception when unique_violation then
    raise exception 'duplicate_code' using errcode = 'P0001';
  end;

  perform app.audit('create', 'location', v_location.id::text, v_reason, null, to_jsonb(v_location));
  return v_location.id;
end $$;

create function public.update_location(p_location_id uuid, p_name_th text, p_is_active boolean, p_reason text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_reason text;
  v_before public.locations;
  v_after public.locations;
begin
  perform app.require_role(array['admin']::public.app_role[]);
  v_reason := app.require_reason(p_reason);

  select * into v_before from public.locations where id = p_location_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  update public.locations
     set name_th = app.require_name(p_name_th),
         is_active = coalesce(p_is_active, is_active)
   where id = p_location_id
  returning * into v_after;

  perform app.audit('update', 'location', p_location_id::text, v_reason, to_jsonb(v_before), to_jsonb(v_after));
end $$;

create function public.delete_location(p_location_id uuid, p_reason text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_reason text;
  v_before public.locations;
begin
  perform app.require_role(array['admin']::public.app_role[]);
  v_reason := app.require_reason(p_reason);

  select * into v_before from public.locations where id = p_location_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  begin
    delete from public.locations where id = p_location_id;
  exception when foreign_key_violation then
    raise exception 'location_in_use' using errcode = 'P0001';
  end;

  perform app.audit('delete', 'location', p_location_id::text, v_reason, to_jsonb(v_before), null);
end $$;

-- ---------------------------------------------------------------------------
-- Users
-- ---------------------------------------------------------------------------

-- Profile, roles and sites for an auth user the server action has just created (or invited).
create function public.create_app_user(
  p_user_id uuid, p_email text, p_name_th text, p_code text,
  p_roles public.app_role[], p_all_sites boolean, p_site_ids uuid[], p_reason text
) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_reason text;
begin
  perform app.require_role(array['admin']::public.app_role[]);
  v_reason := app.require_reason(p_reason);
  if not exists (select 1 from auth.users where id = p_user_id) then
    raise exception 'not_found' using errcode = 'P0001', hint = 'auth user';
  end if;

  begin
    insert into public.app_users (id, code, email, name_th, all_sites, created_at)
    values (p_user_id,
            case when nullif(btrim(p_code), '') is null then null else app.normalize_code(p_code) end,
            lower(btrim(p_email)), app.require_name(p_name_th), coalesce(p_all_sites, false), app.now());
  exception when unique_violation then
    if sqlerrm like '%email%' then
      raise exception 'email_taken' using errcode = 'P0001';
    end if;
    raise exception 'duplicate_code' using errcode = 'P0001';
  end;
  perform app.set_user_access(p_user_id, p_roles, coalesce(p_all_sites, false), p_site_ids);

  perform app.audit('create', 'app_user', p_user_id::text, v_reason, null, app.user_snapshot(p_user_id));
end $$;

-- Replaces the user's roles and sites. An admin cannot remove their own admin role or deactivate
-- themselves, so the system always keeps someone who can undo a mistake.
create function public.update_app_user(
  p_user_id uuid, p_name_th text, p_roles public.app_role[], p_all_sites boolean, p_site_ids uuid[],
  p_is_active boolean, p_reason text
) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_reason text;
  v_before jsonb;
begin
  perform app.require_role(array['admin']::public.app_role[]);
  v_reason := app.require_reason(p_reason);

  perform 1 from public.app_users where id = p_user_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if p_user_id = auth.uid() and (not coalesce(p_is_active, true) or not ('admin' = any (coalesce(p_roles, '{}')))) then
    raise exception 'self_lockout_forbidden' using errcode = 'P0001';
  end if;

  v_before := app.user_snapshot(p_user_id);
  update public.app_users
     set name_th = app.require_name(p_name_th),
         is_active = coalesce(p_is_active, is_active)
   where id = p_user_id;
  perform app.set_user_access(p_user_id, p_roles, coalesce(p_all_sites, false), p_site_ids);

  perform app.audit('update', 'app_user', p_user_id::text, v_reason, v_before, app.user_snapshot(p_user_id));
end $$;

grant execute on function
  public.create_site(text, public.site_type, text, text, boolean, text),
  public.update_site(uuid, text, text, boolean, boolean, text),
  public.delete_site(uuid, text),
  public.create_location(uuid, text, text, text),
  public.update_location(uuid, text, boolean, text),
  public.delete_location(uuid, text),
  public.create_app_user(uuid, text, text, text, public.app_role[], boolean, uuid[], text),
  public.update_app_user(uuid, text, public.app_role[], boolean, uuid[], boolean, text)
to authenticated;

create index audit_log_at on public.audit_log (at desc);
