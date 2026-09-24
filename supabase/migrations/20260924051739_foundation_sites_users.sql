-- 01 foundation: sites, locations, app users with roles and site membership,
-- audit log, and the private `app` helper schema every later policy uses.

create schema if not exists app;
revoke all on schema app from public;
grant usage on schema app to authenticated, service_role;

-- Secure defaults for everything later migrations create in public: anon gets nothing,
-- and functions are not executable until a migration grants them to authenticated.
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke execute on functions from public, anon;
alter default privileges in schema app revoke execute on functions from public, anon;

create type public.app_role as enum (
  'admin', 'purchasing_manager', 'approver', 'warehouse_staff', 'branch_manager', 'branch_staff', 'executive'
);
create type public.site_type as enum ('central', 'branch');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.sites (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  type public.site_type not null,
  name_th text not null,
  timezone text not null default 'Asia/Bangkok',
  is_pilot boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
-- Exactly one central warehouse (spec §1).
create unique index sites_one_central on public.sites (type) where type = 'central';

create table public.locations (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites (id),
  code text not null unique,
  name_th text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index locations_site_id on public.locations (site_id);

create table public.app_users (
  id uuid primary key references auth.users (id) on delete cascade,
  code text unique,
  email text not null unique,
  name_th text not null,
  all_sites boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.user_roles (
  user_id uuid not null references public.app_users (id) on delete cascade,
  role public.app_role not null,
  primary key (user_id, role)
);

create table public.user_sites (
  user_id uuid not null references public.app_users (id) on delete cascade,
  site_id uuid not null references public.sites (id),
  primary key (user_id, site_id)
);
create index user_sites_site_id on public.user_sites (site_id);

create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid references public.app_users (id),
  action text not null,
  entity text not null,
  entity_id text,
  site_id uuid references public.sites (id),
  reason text,
  before jsonb,
  after jsonb
);
create index audit_log_entity on public.audit_log (entity, entity_id);
create index audit_log_actor_id on public.audit_log (actor_id);
create index audit_log_site_id on public.audit_log (site_id);

-- ---------------------------------------------------------------------------
-- Helpers (schema app, not exposed through the Data API)
-- ---------------------------------------------------------------------------

-- Clock used by all domain logic. Tests freeze it with: set local app.now = '<timestamptz>'.
create function app.now() returns timestamptz
language sql stable set search_path = ''
as $$ select coalesce(nullif(current_setting('app.now', true), '')::timestamptz, now()) $$;

-- Today's calendar date in Bangkok; expiry and business-date logic compare against this.
create function app.today() returns date
language sql stable set search_path = ''
as $$ select (app.now() at time zone 'Asia/Bangkok')::date $$;

create function app.uid() returns uuid
language sql stable set search_path = ''
as $$ select auth.uid() $$;

create function app.has_role(p_role public.app_role) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles r join public.app_users u on u.id = r.user_id
    where r.user_id = auth.uid() and r.role = p_role and u.is_active
  )
$$;

create function app.has_any_role(p_roles public.app_role[]) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles r join public.app_users u on u.id = r.user_id
    where r.user_id = auth.uid() and r.role = any (p_roles) and u.is_active
  )
$$;

create function app.can_access_site(p_site_id uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.app_users u
    where u.id = auth.uid() and u.is_active
      and (u.all_sites or exists (select 1 from public.user_sites s where s.user_id = u.id and s.site_id = p_site_id))
  )
$$;

create function app.accessible_site_ids() returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select s.id from public.sites s
  join public.app_users u on u.id = auth.uid() and u.is_active
  where u.all_sites or exists (select 1 from public.user_sites us where us.user_id = u.id and us.site_id = s.id)
$$;

-- Raises unless the caller holds one of the roles; for use at the top of command functions.
create function app.require_role(p_roles public.app_role[]) returns void
language plpgsql stable set search_path = ''
as $$
begin
  if not app.has_any_role(p_roles) then
    raise exception 'forbidden' using errcode = '42501', hint = 'requires one of ' || p_roles::text;
  end if;
end $$;

create function app.require_site(p_site_id uuid) returns void
language plpgsql stable set search_path = ''
as $$
begin
  if not app.can_access_site(p_site_id) then
    raise exception 'forbidden' using errcode = '42501', hint = 'no access to site ' || p_site_id;
  end if;
end $$;

-- The only writer of audit_log.
create function app.audit(
  p_action text, p_entity text, p_entity_id text,
  p_reason text default null, p_before jsonb default null, p_after jsonb default null, p_site_id uuid default null
) returns void
language sql volatile security definer set search_path = ''
as $$
  insert into public.audit_log (at, actor_id, action, entity, entity_id, site_id, reason, before, after)
  values (app.now(), auth.uid(), p_action, p_entity, p_entity_id, p_site_id, p_reason, p_before, p_after)
$$;

revoke all on all functions in schema app from public;
grant execute on all functions in schema app to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Grants and RLS
-- ---------------------------------------------------------------------------

revoke all on public.sites, public.locations, public.app_users, public.user_roles, public.user_sites, public.audit_log from anon;
grant select, insert, update on public.sites, public.locations to authenticated;
grant select, insert, update, delete on public.app_users, public.user_roles, public.user_sites to authenticated;
grant select on public.audit_log to authenticated;

alter table public.sites enable row level security;
alter table public.locations enable row level security;
alter table public.app_users enable row level security;
alter table public.user_roles enable row level security;
alter table public.user_sites enable row level security;
alter table public.audit_log enable row level security;

create policy sites_select on public.sites for select to authenticated
  using (app.can_access_site(id) or app.has_role('admin'));
create policy sites_admin_insert on public.sites for insert to authenticated
  with check (app.has_role('admin'));
create policy sites_admin_update on public.sites for update to authenticated
  using (app.has_role('admin')) with check (app.has_role('admin'));

create policy locations_select on public.locations for select to authenticated
  using (app.can_access_site(site_id) or app.has_role('admin'));
create policy locations_admin_insert on public.locations for insert to authenticated
  with check (app.has_role('admin'));
create policy locations_admin_update on public.locations for update to authenticated
  using (app.has_role('admin')) with check (app.has_role('admin'));

create policy app_users_select on public.app_users for select to authenticated
  using (id = (select auth.uid()) or app.has_role('admin'));
create policy app_users_admin_write on public.app_users for all to authenticated
  using (app.has_role('admin')) with check (app.has_role('admin'));

create policy user_roles_select on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or app.has_role('admin'));
create policy user_roles_admin_write on public.user_roles for all to authenticated
  using (app.has_role('admin')) with check (app.has_role('admin'));

create policy user_sites_select on public.user_sites for select to authenticated
  using (user_id = (select auth.uid()) or app.has_role('admin'));
create policy user_sites_admin_write on public.user_sites for all to authenticated
  using (app.has_role('admin')) with check (app.has_role('admin'));

create policy audit_log_select on public.audit_log for select to authenticated
  using (app.has_any_role(array['admin', 'executive']::public.app_role[])
         or (site_id is not null and app.has_role('branch_manager') and app.can_access_site(site_id)));
