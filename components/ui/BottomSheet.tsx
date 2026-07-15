"use client";

import type { ReactNode } from "react";

/** Slide-up confirmation sheet, anchored to the bottom of the content region. */
export function BottomSheet({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-[rgba(29,28,25,0.5)] animate-fade-in-fast dt:pl-[300px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[452px] dt:max-w-[600px] bg-panel rounded-t-[22px] px-5 pt-6 pb-[30px] animate-slide-up-sheet"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-[38px] h-1 rounded-[2px] bg-edge mx-auto mb-[18px]" />
        {children}
      </div>
    </div>
  );
}
