"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useMounted } from "@/lib/useMounted";
import { Sidebar } from "./Sidebar";
import { BottomTabBar } from "./BottomTabBar";

/**
 * Desktop width tiers (mobile is always 452px):
 *  - wide (1080px): browse lists — /eat, /trips, /trips/[id]
 *  - mid (960px): two-column forms + split screens
 *  - narrow (640px): everything else (summary, settings, invite)
 */
function widthClass(pathname: string): string {
  const NARROW = "max-w-[452px] dt:max-w-[640px]";
  const MID = "max-w-[452px] dt:max-w-[960px]";
  const WIDE = "max-w-[452px] dt:max-w-[1080px]";

  if (pathname === "/eat" || pathname === "/trips") return WIDE;
  const tripDetail = /^\/trips\/([^/]+)$/.exec(pathname);
  if (tripDetail && tripDetail[1] !== "new") return WIDE;

  if (
    pathname === "/eat/new" ||
    pathname === "/trips/new" ||
    pathname === "/profile" ||
    /^\/trips\/[^/]+\/add$/.test(pathname) || // add expense
    /^\/eat\/[^/]+$/.test(pathname) || // eat split (not /eat/[id]/summary)
    /^\/trips\/[^/]+\/split\/[^/]+$/.test(pathname) // trip split
  ) {
    return MID;
  }

  return NARROW;
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const mounted = useMounted();

  // Static, store-independent placeholder so SSR and first client render agree.
  if (!mounted) return <div className="min-h-screen bg-canvas" />;

  // Login (and the redirect-only root) render full-bleed with no shell.
  if (pathname === "/login" || pathname === "/") return <>{children}</>;

  return (
    <div className="min-h-screen bg-canvas dt:pl-[300px]">
      <Sidebar />
      <main
        className={cn(
          "w-full mx-auto min-h-screen bg-panel shadow-panel dt:shadow-none animate-fade-in-fast",
          widthClass(pathname),
        )}
      >
        {children}
      </main>
      <BottomTabBar />
    </div>
  );
}
