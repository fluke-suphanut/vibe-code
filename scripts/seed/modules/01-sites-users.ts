import { mockUserId } from "../../../mock-data";
import type { SeedModule } from "../context";

const seed: SeedModule = async ({ sql, admin, mock, password, log }) => {
  const { sites, locations, users } = mock.master;

  await sql.begin(async (tx) => {
    for (const s of sites) {
      await tx`
        insert into public.sites (code, type, name_th, timezone, is_pilot)
        values (${s.code}, ${s.type}, ${s.name_th}, ${s.timezone}, ${s.pilot ?? false})
        on conflict (code) do nothing`;
    }
    for (const l of locations) {
      await tx`
        insert into public.locations (site_id, code, name_th)
        select id, ${l.code}, ${l.name_th} from public.sites where code = ${l.site}
        on conflict (code) do nothing`;
    }
  });
  log(`${sites.length} sites, ${locations.length} locations`);

  for (const u of users) {
    const id = mockUserId(u.code);
    const { error } = await admin.auth.admin.createUser({ id, email: u.email, password, email_confirm: true });
    if (error && !/already/i.test(error.message)) throw new Error(`auth user ${u.code}: ${error.message}`);
  }

  await sql.begin(async (tx) => {
    for (const u of users) {
      const id = mockUserId(u.code);
      const allSites = u.sites.includes("*");
      await tx`
        insert into public.app_users (id, code, email, name_th, all_sites)
        values (${id}, ${u.code}, ${u.email}, ${u.name_th}, ${allSites})
        on conflict (id) do nothing`;
      for (const role of u.roles) {
        await tx`insert into public.user_roles (user_id, role) values (${id}, ${role}) on conflict do nothing`;
      }
      if (!allSites) {
        await tx`
          insert into public.user_sites (user_id, site_id)
          select ${id}, id from public.sites where code in ${tx(u.sites)}
          on conflict do nothing`;
      }
    }
  });
  log(`${users.length} users (password from SEED_USER_PASSWORD)`);
};

export default seed;
