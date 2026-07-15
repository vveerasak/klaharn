"use client";

import { Plus } from "lucide-react";
import { cn } from "@/lib/cn";

/** Floating pill action button, centered in the content region. */
export function Fab({
  label,
  onClick,
  variant = "dark",
}: {
  label: string;
  onClick: () => void;
  variant?: "dark" | "eat";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "ts-fixed fixed bottom-[92px] z-30 flex items-center gap-2 rounded-full px-[26px] py-[15px] text-[15px] font-semibold",
        variant === "eat"
          ? "bg-terracotta text-on-accent shadow-fab-eat"
          : "bg-ink text-panel shadow-fab-dark",
      )}
    >
      <Plus size={18} strokeWidth={2.4} />
      {label}
    </button>
  );
}
