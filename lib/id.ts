let counter = 0;

/** Collision-safe id generator, e.g. `uid("t") -> "t1a2b3c-0"`. */
export function uid(prefix = ""): string {
  counter += 1;
  return `${prefix}${Date.now().toString(36)}-${counter}`;
}
