import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type Database = PostgresJsDatabase<typeof schema>;

/**
 * Lazy singleton so importing this module never touches the network or throws
 * before env is available (Next loads `.env.local` at build/runtime; scripts
 * use `--env-file` / `process.loadEnvFile`).
 *
 * Uses `DATABASE_URL` (the Supabase transaction pooler, :6543) with
 * `prepare: false` — pgbouncer transaction mode does not support prepared
 * statements. Migrations run against `DIRECT_URL` via drizzle.config.ts.
 */
let sql: ReturnType<typeof postgres> | undefined;
let instance: Database | undefined;

export function getDb(): Database {
  if (!instance) {
    const url = process.env.DATABASE_URL ?? process.env.DIRECT_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    sql = postgres(url, { prepare: false });
    instance = drizzle(sql, { schema });
  }
  return instance;
}

/** Ergonomic accessor: `db.select()...` initializes the pool on first use. */
export const db = new Proxy({} as Database, {
  get(_target, prop) {
    const real = getDb() as unknown as Record<string | symbol, unknown>;
    const value = real[prop];
    return typeof value === "function" ? value.bind(real) : value;
  },
});

/** Close the pool (scripts / tests). */
export async function closeDb(): Promise<void> {
  if (sql) await sql.end({ timeout: 5 });
  sql = undefined;
  instance = undefined;
}
