/**
 * JSON-safe serialization. Money is stored/computed as `bigint` minor units;
 * on the wire it becomes a plain JSON integer (safe — klaharn amounts are far
 * below 2^53). Dates become ISO-8601 strings. Use before NextResponse.json,
 * whose default stringify throws on bigint.
 */
export function serialize<T>(value: T): unknown {
  return JSON.parse(
    JSON.stringify(value, (_key, val) => (typeof val === "bigint" ? Number(val) : val)),
  );
}

/** A bigint minor-unit amount → number for API output. */
export function minorToNumber(v: bigint): number {
  return Number(v);
}
