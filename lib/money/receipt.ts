import { allocate, allocateClampedEqual, allocateEqual, roundDiv } from "./allocate";
import type { ItemMinor, ReceiptComputationMinor, ReceiptMinor } from "./types";

const BPS = 10_000n;

export function billTotalMinor(items: ItemMinor[]): bigint {
  return items.reduce((s, it) => s + it.priceMinor, 0n);
}

export function foodSubtotalMinor(items: ItemMinor[]): bigint {
  return items.reduce((s, it) => (it.alcohol ? s : s + it.priceMinor), 0n);
}

export function alcoholSubtotalMinor(items: ItemMinor[]): bigint {
  return items.reduce((s, it) => (it.alcohol ? s + it.priceMinor : s), 0n);
}

/** Discount in minor units, clamped to [0, foodSubtotal]. */
export function receiptDiscountMinor(r: ReceiptMinor): bigint {
  const fs = foodSubtotalMinor(r.items);
  const raw =
    r.discountType === "percent"
      ? roundDiv(fs * BigInt(Math.trunc(r.foodDiscountPctBps)), BPS)
      : r.foodDiscountMinor;
  if (raw <= 0n) return 0n;
  return raw > fs ? fs : raw;
}

/** Split one item's price equally among its claimers (empty → the pool). */
export function splitItemMinor(item: ItemMinor, pool: string[]): Array<[string, bigint]> {
  const claimers = item.claimedBy.length ? item.claimedBy : pool;
  if (claimers.length === 0) return [];
  const parts = allocateEqual(item.priceMinor, claimers.length);
  return claimers.map((id, i) => [id, parts[i]]);
}

/**
 * Per-person NET shares in the receipt's OWN currency — integer re-spec of the
 * prototype `receiptCompute`, order of operations preserved:
 *   items → food-only discount → service on post-discount → VAT on (post-disc + service).
 * Every aggregate is rounded once, then `allocate`d so Σ per-person === aggregate.
 */
export function receiptComputeMinor(
  r: ReceiptMinor,
  pool: string[],
): ReceiptComputationMinor {
  const items = r.items ?? [];
  const gross = new Map<string, bigint>();
  const food = new Map<string, bigint>();
  for (const id of pool) {
    gross.set(id, 0n);
    food.set(id, 0n);
  }

  // 1) split each item among claimers
  for (const it of items) {
    for (const [id, share] of splitItemMinor(it, pool)) {
      gross.set(id, (gross.get(id) ?? 0n) + share);
      food.set(id, (food.get(id) ?? 0n) + (it.alcohol ? 0n : share));
    }
  }

  const ids = Array.from(gross.keys());
  const grossArr = ids.map((id) => gross.get(id) ?? 0n);
  const foodArr = ids.map((id) => food.get(id) ?? 0n);

  const foodSub = foodSubtotalMinor(items);
  const alcSub = alcoholSubtotalMinor(items);
  const disc = receiptDiscountMinor(r);
  const equalSplit = r.discountType !== "percent" && r.discountSplit === "equal";
  const serviceBps = Math.trunc(r.serviceRateBps);
  const vatBps = Math.trunc(r.vatRateBps);

  // 2)+3) distribute discount
  const dp = equalSplit
    ? allocateClampedEqual(disc, grossArr)
    : allocate(disc, foodArr).map((d, i) => (d > grossArr[i] ? grossArr[i] : d));

  // 4) after-discount per person + aggregate
  const afterD = grossArr.map((g, i) => g - dp[i]);
  const afterDiscTotal = afterD.reduce((s, v) => s + v, 0n);
  const discApplied = dp.reduce((s, v) => s + v, 0n);

  // 5) service on the post-discount aggregate
  const serviceTotal = roundDiv(afterDiscTotal * BigInt(serviceBps), BPS);
  const svc = allocate(serviceTotal, afterD);

  // 6) VAT on (post-discount + service)
  const vatBase = afterD.map((a, i) => a + svc[i]);
  const vatBaseTotal = afterDiscTotal + serviceTotal;
  const vatTotal = roundDiv(vatBaseTotal * BigInt(vatBps), BPS);
  const vat = allocate(vatTotal, vatBase);

  // 7) per-person net (Σ === net by construction)
  const perNet = new Map<string, bigint>();
  ids.forEach((id, i) => perNet.set(id, afterD[i] + svc[i] + vat[i]));
  const net = afterDiscTotal + serviceTotal + vatTotal;

  return {
    gross,
    food,
    perNet,
    foodSub,
    alcSub,
    disc: discApplied,
    service: serviceTotal,
    vat: vatTotal,
    net,
    equalSplit,
    serviceBps,
    vatBps,
  };
}
