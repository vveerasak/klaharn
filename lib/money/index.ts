/**
 * klaharn money engine — authoritative, integer-minor-unit arithmetic.
 * See docs/BACKEND_DESIGN.md §2. All amounts are `bigint` minor units;
 * every division routes through the largest-remainder `allocate` primitive.
 */
export * from "./types";
export * from "./allocate";
export * from "./currency";
export * from "./receipt";
export * from "./trip";
export * from "./adapt";
