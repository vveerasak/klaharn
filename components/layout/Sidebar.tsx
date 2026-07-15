"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Briefcase, User, UtensilsCrossed } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { Avatar } from "@/components/ui/primitives";
import { useSessionStore } from "@/stores/sessionStore";

const NAV: { href: string; label: string; icon: LucideIcon; match: (p: string) => boolean }[] = [
  { href: "/eat", label: "หารบิล", icon: UtensilsCrossed, match: (p) => p.startsWith("/eat") },
  { href: "/trips", label: "ทริป", icon: Briefcase, match: (p) => p.startsWith("/trips") },
  { href: "/profile", label: "โปรไฟล์", icon: User, match: (p) => p.startsWith("/profile") },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const profile = useSessionStore((s) => s.profile);

  return (
    <aside className="hidden dt:flex fixed inset-y-0 left-0 w-[300px] z-[5] flex-col justify-between bg-panel border-r border-line-sidebar px-6 py-[34px]">
      <div>
        <div className="flex items-center gap-3 mb-9 px-1">
          <div className="w-[38px] h-[38px] rounded-[11px] bg-green text-white flex items-center justify-center text-[20px] font-bold">
            ₿
          </div>
          <div className="text-[19px] font-bold">klaharn</div>
        </div>

        <nav className="flex flex-col gap-1.5">
          {NAV.map(({ href, label, icon: Icon, match }) => {
            const active = match(pathname);
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  "flex items-center gap-3 w-full text-left px-3.5 py-3 rounded-[13px] text-[15px] font-semibold",
                  active ? "bg-ink text-panel" : "text-secondary hover:bg-black/[0.03]",
                )}
              >
                <Icon size={20} strokeWidth={1.9} />
                {label}
              </Link>
            );
          })}
        </nav>
      </div>

      <button
        type="button"
        onClick={() => router.push("/profile")}
        className="flex items-center gap-3 p-3 rounded-[14px] bg-card border border-line text-left"
      >
        <Avatar color="#4c6138" initial={profile.name} size={38} />
        <div className="min-w-0">
          <div className="text-[14px] font-semibold truncate">{profile.fullName}</div>
          <div className="text-[11.5px] text-muted truncate">{profile.email}</div>
        </div>
      </button>
    </aside>
  );
}
