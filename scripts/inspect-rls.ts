/**
 * Read-only: report the connecting role's privileges, per-table RLS state +
 * owner, and any anon/authenticated grants (Data API / PostgREST exposure) on
 * the public schema. Run: npm run db:inspect-rls
 */
import postgres from "postgres";

async function main(): Promise<void> {
  const url = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
  if (!url) throw new Error("DIRECT_URL / DATABASE_URL not set");
  const sql = postgres(url, { prepare: false });
  try {
    const role = await sql`
      select current_user as role, r.rolsuper, r.rolbypassrls
      from pg_roles r where r.rolname = current_user`;
    console.log("connecting role:", role[0]);

    const tables = await sql`
      select c.relname as table,
             pg_get_userbyid(c.relowner) as owner,
             c.relrowsecurity as rls_enabled,
             c.relforcerowsecurity as rls_forced
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r'
      order by c.relname`;
    console.log("\npublic tables (rls_enabled / forced / owner):");
    for (const t of tables) {
      console.log(`  ${t.table.padEnd(24)} rls=${t.rls_enabled}  force=${t.rls_forced}  owner=${t.owner}`);
    }

    const grants = await sql`
      select table_name, grantee, string_agg(privilege_type, ',' order by privilege_type) as privs
      from information_schema.role_table_grants
      where table_schema = 'public' and grantee in ('anon', 'authenticated')
      group by table_name, grantee
      order by table_name, grantee`;
    console.log("\nanon/authenticated grants on public tables (Data API surface):");
    if (grants.length === 0) console.log("  (none — Data API cannot touch these tables)");
    for (const g of grants) console.log(`  ${g.table_name.padEnd(24)} ${g.grantee.padEnd(14)} ${g.privs}`);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

void main();
