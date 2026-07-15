"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Copy-to-clipboard with a transient "copied" flag (default 1.8s). */
export function useCopy(text: string, ms = 1800) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const copy = useCallback(() => {
    try {
      navigator.clipboard.writeText(text);
    } catch {
      /* clipboard unavailable — no-op */
    }
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), ms);
  }, [text, ms]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  return { copied, copy };
}
