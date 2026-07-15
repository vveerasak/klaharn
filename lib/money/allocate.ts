/**
 * Largest-remainder (Hamilton) allocation — the single anti-drift primitive.
 *
 * Every place we divide money (splitting an item among claimers, spreading a
 * discount / service / VAT across people, converting FX) routes through here so
 * the integer parts ALWAYS sum back to the exact whole. "หารไม่ลงตัว" is
 * impossible: leftover minor units are handed to the largest fractional
 * remainders (ties broken by ascending index), deterministically.
 *
 * Domain invariant: callers pass non-negative `total` and `weights`.
 */

/** Half-up division: the ONLY place a percentage / FX rate is rounded. */
export function roundDiv(num: bigint, den: bigint): bigint {
  if (den === 0n) throw new Error("roundDiv: division by zero");
  let n = num;
  let d = den;
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  if (n >= 0n) return (n + d / 2n) / d;
  return -((-n + d / 2n) / d);
}

/** Split `total` across `weights`; Σ result === total, exactly. */
export function allocate(total: bigint, weights: bigint[]): bigint[] {
  const n = weights.length;
  if (n === 0) return [];

  let W = 0n;
  for (const w of weights) W += w;
  // Degenerate (all-zero weights) → split equally.
  if (W === 0n) return allocate(total, new Array<bigint>(n).fill(1n));

  const parts = new Array<bigint>(n);
  const rem = new Array<bigint>(n);
  let assigned = 0n;
  for (let i = 0; i < n; i++) {
    const prod = total * weights[i];
    const q = prod / W; // floor for non-negative operands
    parts[i] = q;
    rem[i] = prod - q * W; // in [0, W)
    assigned += q;
  }

  let leftover = total - assigned; // integer in [0, n) for the non-negative domain
  if (leftover !== 0n) {
    const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => {
      if (rem[a] !== rem[b]) return rem[a] > rem[b] ? -1 : 1; // remainder desc
      return a - b; // index asc (deterministic tie-break)
    });
    const dir = leftover > 0n ? 1n : -1n;
    let count = leftover > 0n ? leftover : -leftover;
    let k = 0;
    while (count > 0n) {
      parts[order[k % n]] += dir;
      k++;
      count--;
    }
  }
  return parts;
}

/** Equal split of `total` into `n` integer parts summing exactly to `total`. */
export function allocateEqual(total: bigint, n: number): bigint[] {
  if (n <= 0) return [];
  return allocate(total, new Array<bigint>(n).fill(1n));
}

/**
 * Equal split capped per-person, with NO shortfall redistribution — reproduces
 * the prototype's `Math.min(disc / N, base)` for equal-mode fixed-amount
 * discounts (the applied total may be < `total` when caps bind).
 */
export function allocateClampedEqual(total: bigint, caps: bigint[]): bigint[] {
  const n = caps.length;
  if (n === 0) return [];
  const equal = allocateEqual(total, n);
  return equal.map((e, i) => (e < caps[i] ? e : caps[i]));
}
