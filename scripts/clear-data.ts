/**
 * Wipe all user data (trips + bills and everything that cascades from them),
 * leaving reference tables (currencies, fx_rates) and the mock profile intact
 * so the API still works and the app starts empty.
 *
 * Run: `npm run db:clear`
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
    console.log("✓ cleared all trips + bills (profile, currencies, fx kept)");
  } catch (err) {
    console.error("clear failed:", err);
    process.exitCode = 1;
  } finally {
    await closeDb();
  }
}

void main();
