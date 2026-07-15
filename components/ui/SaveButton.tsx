"use client";

import { cn } from "@/lib/cn";

const VARIANTS: Record<"green" | "eat" | "dark", string> = {
  green: "bg-green text-panel shadow-[0_8px_24px_rgba(76,97,56,0.28)]",
  eat: "bg-terracotta text-on-accent shadow-[0_8px_24px_rgba(194,107,79,0.28)]",
  dark: "bg-ink text-panel shadow-[0_8px_24px_rgba(29,28,25,0.22)]",
};

/** Fixed full-width action button anchored to the bottom of the content region. */
export function SaveButton({
  label,
  onClick,
  disabled = false,
  variant = "green",
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  variant?: "green" | "eat" | "dark";
}) {
  return (
    <button
      type="button"
      onClick={disabled ? undefined : onClick}
      aria-disabled={disabled}
      className={cn(
        "ts-fixed fixed bottom-6 z-20 w-[calc(100%-32px)] max-w-[420px] dt:max-w-[608px] rounded-[16px] p-4 text-[15.5px] font-semibold",
        disabled ? "bg-edge text-white pointer-events-none" : VARIANTS[variant],
      )}
    >
      {label}
    </button>
  );
}
