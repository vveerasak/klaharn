"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Briefcase, UtensilsCrossed } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

const TABS: {
  href: string;
  label: string;
  icon: LucideIcon;
  match: (p: string) => boolean;
  active: string;
}[] = [
  { href: "/eat", label: "หารบิล", icon: UtensilsCrossed, match: (p) => p.startsWith("/eat"), active: "text-terracotta" },
  { href: "/trips", label: "ทริป", icon: Briefcase, match: (p) => p.startsWith("/trips"), active: "text-green" },
];

export function BottomTabBar() {
  const pathname = usePathname();
  // Only the two browse roots show the tab bar; sub-screens have their own bars.
  if (pathname !== "/eat" && pathname !== "/trips") return null;
  return (
    <nav className="dt:hidden ts-fixed fixed bottom-0 z-30 w-full max-w-[452px] flex bg-card border-t border-line pt-[9px] pb-[22px] shadow-tabbar">
      {TABS.map(({ href, label, icon: Icon, match, active }) => {
        const isActive = match(pathname);
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              "flex-1 flex flex-col items-center gap-1 py-1",
              isActive ? active : "text-tab-inactive",
            )}
          >
            <Icon size={23} strokeWidth={1.9} />
            <span className="text-[11px] font-semibold">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
