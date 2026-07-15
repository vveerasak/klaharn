"use client";

import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";

export function BackHeader({
  title,
  subtitle,
  onBack,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  onBack?: () => void;
}) {
  const router = useRouter();
  return (
    <div className="pt-[50px] dt:pt-8 pb-3.5 px-4 dt:px-7 flex items-center gap-3">
      <button
        type="button"
        aria-label="ย้อนกลับ"
        onClick={onBack ?? (() => router.back())}
        className="w-10 h-10 rounded-full bg-card border border-line flex items-center justify-center shrink-0"
      >
        <ChevronLeft size={20} strokeWidth={2} />
      </button>
      <div>
        <div className="text-[19px] font-bold leading-tight">{title}</div>
        {subtitle ? <div className="text-xs text-muted mt-0.5">{subtitle}</div> : null}
      </div>
    </div>
  );
}
