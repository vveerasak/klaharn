"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useMounted } from "@/lib/useMounted";
import { useTripsStore } from "@/stores/tripsStore";
import { useEatStore } from "@/stores/eatStore";
import { useSessionStore } from "@/stores/sessionStore";
import { Sidebar } from "./Sidebar";
import { BottomTabBar } from "./BottomTabBar";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const mounted = useMounted();
  const hydrate = useTripsStore((s) => s.hydrate);
  const hydrateEat = useEatStore((s) => s.hydrateEat);
  const profileReady = useSessionStore((s) => s.profileReady);

  // Load trips + bills from the API once the client is mounted.
  useEffect(() => {
    void hydrate();
    void hydrateEat();
  }, [hydrate, hydrateEat]);

  // First-run gate: an unconfigured browser must set up a profile before using
  // the app. Public routes + invite links (which redirect to onboarding
  // themselves, preserving the return path) are exempt.
  useEffect(() => {
    if (!mounted) return;
    const isPublic = pathname === "/login" || pathname === "/onboarding" || pathname === "/";
    const isJoin = pathname.endsWith("/join");
    if (!profileReady && !isPublic && !isJoin) router.replace("/login");
  }, [mounted, profileReady, pathname, router]);

  // Static, store-independent placeholder so SSR and first client render agree.
  if (!mounted) return <div className="min-h-screen bg-canvas" />;

  // Login, onboarding, and the redirect-only root render full-bleed (no shell).
  if (pathname === "/login" || pathname === "/onboarding" || pathname === "/") return <>{children}</>;

  return (
    <div className="min-h-screen bg-canvas dt:pl-[300px]">
      <Sidebar />
      {/* Mobile: centered 452 phone column on the canvas. Desktop: the panel
          fills the whole content region flush against the sidebar (no gap). */}
      <main className="w-full max-w-[452px] mx-auto dt:max-w-none dt:mx-0 min-h-screen bg-panel shadow-panel dt:shadow-none animate-fade-in-fast">
        {children}
      </main>
      <BottomTabBar />
    </div>
  );
}
