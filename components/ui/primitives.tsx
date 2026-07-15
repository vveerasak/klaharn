import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { Search } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Member } from "@/lib/types";

/* ------------------------------- Search box ------------------------------ */

export function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <div className="flex items-center gap-[9px] bg-inset border border-line rounded-[12px] px-3.5 py-[11px]">
      <Search size={18} strokeWidth={2} className="text-muted shrink-0" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="flex-1 min-w-0 text-[14px] bg-transparent"
      />
    </div>
  );
}

/* -------------------------------- Avatar -------------------------------- */

export function Avatar({
  color,
  initial,
  size = 34,
  className,
}: {
  color: string;
  initial: string;
  size?: number;
  className?: string;
}) {
  return (
    <div
      style={{ width: size, height: size, background: color, fontSize: size > 30 ? 13 : 11 }}
      className={cn(
        "rounded-full text-white flex items-center justify-center font-semibold shrink-0",
        className,
      )}
    >
      {initial}
    </div>
  );
}

/** Overlapping 28px avatar stack (2px white border, -8px overlap). */
export function AvatarStack({ members }: { members: Pick<Member, "id" | "color" | "initial">[] }) {
  return (
    <div className="flex">
      {members.map((m) => (
        <div
          key={m.id}
          style={{ background: m.color }}
          className="w-7 h-7 rounded-full text-white flex items-center justify-center text-[11px] font-semibold border-2 border-card -mr-2 last:mr-0"
        >
          {m.initial}
        </div>
      ))}
    </div>
  );
}

/* ------------------------------ Status pill ------------------------------ */

export function StatusPill({
  tone,
  children,
}: {
  tone: "joined" | "pending";
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "text-[11.5px] font-semibold px-2.5 py-1 rounded-full whitespace-nowrap",
        tone === "joined"
          ? "bg-green-tint text-green-dark"
          : "bg-pending text-terracotta",
      )}
    >
      {children}
    </span>
  );
}

/* --------------------------------- Card --------------------------------- */

export function Card({ className, ...props }: ComponentPropsWithoutRef<"div">) {
  return (
    <div
      className={cn("bg-card border border-line rounded-[18px]", className)}
      {...props}
    />
  );
}

/* --------------------------------- Text --------------------------------- */

/** Uppercase tracked eyebrow, e.g. "QUICK SPLIT · หารบิล". */
export function Eyebrow({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div
      className={cn(
        "text-[12px] font-semibold uppercase tracking-[0.14em] opacity-[0.72]",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Secondary section header, e.g. "บิลล่าสุด". */
export function SectionLabel({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn("text-[13px] font-semibold text-secondary", className)}>
      {children}
    </div>
  );
}

/** Muted field label above an input, e.g. "ชื่อร้าน / มื้อ". */
export function FieldLabel({ children }: { children: ReactNode }) {
  return <div className="text-[12.5px] font-semibold text-muted mb-2.5">{children}</div>;
}

/* ------------------------------ Chip / dot ------------------------------ */

export function ChipDot({ color, initial }: { color: string; initial: string }) {
  return (
    <span
      style={{ background: color }}
      className="w-5 h-5 rounded-full text-white flex items-center justify-center text-[10px] font-bold shrink-0"
    >
      {initial}
    </span>
  );
}

/** Pill chip using the selected/toggle idiom (green outline + tint when active). */
export function Chip({
  active,
  onClick,
  children,
  dot,
}: {
  active: boolean;
  onClick?: () => void;
  children: ReactNode;
  dot?: { color: string; initial: string };
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex items-center gap-[7px] rounded-full px-[13px] py-2 text-[13.5px] font-semibold border-[1.5px]",
        active
          ? "border-green bg-green-tint text-green-dark"
          : "border-line bg-card text-secondary",
      )}
    >
      {dot ? <ChipDot color={dot.color} initial={dot.initial} /> : null}
      {children}
    </button>
  );
}

/** Compact currency chip (THB / JPY / …). */
export function CurChip({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "px-2 py-1.5 rounded-[8px] text-[11.5px] font-semibold border-[1.5px]",
        active
          ? "border-green bg-green-tint text-green-dark"
          : "border-line bg-card text-muted",
      )}
    >
      {label}
    </button>
  );
}

/* ------------------------------- Google "G" ------------------------------ */

export function GoogleG({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <path
        fill="#4285F4"
        d="M45.12 24.5c0-1.56-.14-3.06-.4-4.5H24v8.51h11.84c-.51 2.75-2.06 5.08-4.39 6.64v5.52h7.11c4.16-3.83 6.56-9.47 6.56-16.17z"
      />
      <path
        fill="#34A853"
        d="M24 46c5.94 0 10.92-1.97 14.56-5.33l-7.11-5.52c-1.97 1.32-4.49 2.1-7.45 2.1-5.73 0-10.58-3.87-12.31-9.07H4.34v5.7C7.96 41.07 15.4 46 24 46z"
      />
      <path
        fill="#FBBC05"
        d="M11.69 28.18c-.44-1.32-.69-2.73-.69-4.18s.25-2.86.69-4.18v-5.7H4.34C2.85 17.09 2 20.45 2 24s.85 6.91 2.34 9.88l7.35-5.7z"
      />
      <path
        fill="#EA4335"
        d="M24 10.75c3.23 0 6.13 1.11 8.41 3.29l6.31-6.31C34.91 4.18 29.93 2 24 2 15.4 2 7.96 6.93 4.34 14.12l7.35 5.7c1.73-5.2 6.58-9.07 12.31-9.07z"
      />
    </svg>
  );
}
