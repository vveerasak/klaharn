/**
 * Defense-in-depth: the Supabase Data API (PostgREST) exposes public tables to
 * the browser anon/authenticated keys. This app never uses PostgREST — all
 * access goes through the privileged Drizzle connection (role `postgres`, which
 * has BYPASSRLS) — so enabling RLS with NO policies denies the Data API while
 * leaving the app untouched.
 *
 * Enables RLS on every base table in `public` that doesn't have it, and reports
 * any existing policies (there should be none; a policy would re-open access).
 * Idempotent. Run: npm run db:harden-rls
 */
import postgres from "postgres";

async function main(): Promise<void> {
  const url = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
  if (!url) throw new Error("DIRECT_URL / DATABASE_URL not set");
  const sql = postgres(url, { prepare: false });
  try {
    const policies = await sql`
      select schemaname, tablename, policyname, roles, cmd
      from pg_policies where schemaname = 'public' order by tablename, policyname`;
    if (policies.length) {
      console.log("⚠ existing policies (review — these RE-OPEN access under RLS):");
      for (const p of policies) console.log(`  ${p.tablename}.${p.policyname} roles=${p.roles} cmd=${p.cmd}`);
    } else {
      console.log("✓ no RLS policies present — RLS-enabled tables are deny-all for anon/authenticated");
    }

    const off = await sql`
      select c.relname as table
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity = false
      order by c.relname`;
    if (off.length === 0) {
      console.log("\n✓ RLS already enabled on every public base table");
    } else {
      console.log(`\nenabling RLS on ${off.length} table(s):`);
      for (const t of off) {
        await sql.unsafe(`alter table public.${t.table} enable row level security`);
        console.log(`  ✓ ${t.table}`);
      }
    }
  } finally {
    await sql.end({ timeout: 5 });
  }
}

void main();
