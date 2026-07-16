/**
 * Auth cutover reset: wipe ALL user data AND profiles (including the seeded mock
 * profile), leaving only reference tables (currencies, countries, fx_rates).
 * After this, real Google users get fresh profiles keyed by their auth uid.
 *
 * Destructive + irreversible. Run once when switching AUTH_MODE=live:
 *   npm run db:reset-auth
 */
import { closeDb, getDb } from "@/lib/db/client";
import * as s from "@/lib/db/schema";

async function main(): Promise<void> {
  const db = getDb();
  try {
    // trips → cascades members/currencies/expenses/items/claims/settlements/payments/invites
    await db.delete(s.trips);
    // bills → cascades members/items/claims/(bill invites)
    await db.delete(s.bills);
    // profiles last: removes the mock profile so nothing dangles on the old id.
    await db.delete(s.profiles);
    console.log("✓ auth reset — trips, bills, and all profiles cleared (reference tables kept)");
  } catch (err) {
    console.error("reset-auth failed:", err);
    process.exitCode = 1;
  } finally {
    await closeDb();
  }
}

void main();
