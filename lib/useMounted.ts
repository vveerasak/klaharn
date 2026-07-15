"use client";

import { useSyncExternalStore } from "react";

const emptySubscribe = () => () => {};

/**
 * True only after the first client-side mount (false during SSR and the
 * initial hydration render) — used to gate rendering of persisted
 * (localStorage) state so server and first client render agree.
 */
export function useMounted(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}
