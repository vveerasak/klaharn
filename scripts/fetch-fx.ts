/**
 * Fetch real FX rates (base THB) from exchangerate-api.com and snapshot them
 * into `fx_rates`, keyed by today's calendar day in the FX day timezone
 * (Asia/Bangkok). Idempotent per day: re-running updates the same day's rows.
 *
 * Run daily (cron): `npm run fx:fetch`
 * Env: FX_API_BASE_URL, FX_API_KEY, FX_DAY_TZ (see .env.example).
 */
import { ALL_CURRENCIES, scaleRate } from "@/lib/money/currency";
import { fxDayStart, todayFxDay } from "@/lib/fx/day";
import type { CurrencyCode } from "@/lib/types";
import { closeDb, getDb } from "@/lib/db/client";
import * as s from "@/lib/db/schema";

interface ExchangeRateResponse {
  result: string;
  "error-type"?: string;
  base_code?: string;
  conversion_rates?: Record<string, number>;
}

async function fetchRates(): Promise<Record<string, number>> {
  const base = process.env.FX_API_BASE_URL;
  const key = process.env.FX_API_KEY;
  if (!base || !key) throw new Error("FX_API_BASE_URL and FX_API_KEY must be set");

  const res = await fetch(`${base}/${key}/latest/THB`);
  if (!res.ok) throw new Error(`FX API HTTP ${res.status}`);
  const body = (await res.json()) as ExchangeRateResponse;
  if (body.result !== "success" || !body.conversion_rates) {
    throw new Error(`FX API error: ${body["error-type"] ?? "unknown"}`);
  }
  return body.conversion_rates;
}

async function main(): Promise<void> {
  const db = getDb();
  try {
    const rates = await fetchRates(); // 1 THB = rates[CUR] CUR
    const day = todayFxDay();
    const effectiveAt = fxDayStart(day);

    let written = 0;
    for (const code of ALL_CURRENCIES as CurrencyCode[]) {
      if (code === "THB") continue;
      const perThb = rates[code];
      if (!perThb || perThb <= 0) {
        console.warn(`skip ${code}: no rate in API response`);
        continue;
      }
      // THB per 1 unit of `code` = 1 / (units of code per 1 THB).
      const rateScaled = scaleRate(1 / perThb);
      await db
        .insert(s.fxRates)
        .values({ quoteCode: code, pivotCode: "THB", rateScaled, effectiveAt, source: "exchangerate-api" })
        .onConflictDoUpdate({
          target: [s.fxRates.quoteCode, s.fxRates.pivotCode, s.fxRates.effectiveAt],
          set: { rateScaled, source: "exchangerate-api" },
        });
      written++;
    }
    console.log(`✓ fx snapshot for ${day}: ${written} rates`);
  } catch (err) {
    console.error("fx fetch failed:", err);
    process.exitCode = 1;
  } finally {
    await closeDb();
  }
}

void main();
