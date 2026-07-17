"use client";

import { useEffect, useRef, useState } from "react";
import type { Receipt } from "@/lib/types";
import type { Adjustments } from "@/components/split/Breakdown";

/**
 * Instant-feedback receipt adjustments (discount / service / VAT).
 *
 * Typing must not fire an API call per keystroke. This keeps the edited fields
 * in LOCAL state so the merged receipt — and everything computed from it
 * (breakdown, net total, per-person) — updates immediately, then persists ONCE
 * after the user pauses (debounced) and again on unmount so nothing is lost.
 *
 * `receipt` is the stored value; the returned `receipt` is it with the local
 * edits overlaid. `persist` receives the accumulated patch.
 */
export function useReceiptAdjustments(
  receipt: Receipt | undefined,
  persist: ((patch: Adjustments) => void) | undefined,
  delay = 450,
): { receipt: Receipt | undefined; onAdjust: (patch: Adjustments) => void } {
  const [adj, setAdj] = useState<Adjustments>({});
  const pending = useRef<Adjustments>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const persistRef = useRef(persist);
  // Keep the latest `persist` without touching the ref during render (the debounced
  // flush / unmount flush read it well after this effect has run).
  useEffect(() => {
    persistRef.current = persist;
  });

  const flush = () => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    const patch = pending.current;
    if (Object.keys(patch).length > 0) {
      pending.current = {};
      persistRef.current?.(patch);
    }
  };

  // Flush any pending edit when leaving the screen.
  useEffect(() => () => flush(), []);

  const onAdjust = (patch: Adjustments) => {
    setAdj((a) => ({ ...a, ...patch }));
    pending.current = { ...pending.current, ...patch };
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, delay);
  };

  return {
    receipt: receipt ? ({ ...receipt, ...adj } as Receipt) : receipt,
    onAdjust,
  };
}
