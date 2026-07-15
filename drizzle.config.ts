import { defineConfig } from "drizzle-kit";

// Load .env.local for CLI runs (Node 20.12+). App runtime gets env from Next.
try {
  process.loadEnvFile(".env.local");
} catch {
  // no .env.local (e.g. CI) — rely on the ambient environment
}

const url = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
if (!url) {
  throw new Error("DIRECT_URL (or DATABASE_URL) must be set to run drizzle-kit");
}

export default defineConfig({
  schema: "./lib/db/schema/index.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url },
  strict: true,
  verbose: true,
});
