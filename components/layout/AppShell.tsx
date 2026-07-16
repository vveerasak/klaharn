"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useMounted } from "@/lib/useMounted";
import { AUTH_LIVE } from "@/lib/auth/mode";
import { apiGet } from "@/lib/api/client";
import type { CurrencyCode } from "@/lib/types";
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
  const setupProfile = useSessionStore((s) => s.setupProfile);
  const logout = useSessionStore((s) => s.logout);
  // Live only: false until the server session check resolves. Protected routes
  // don't render until then, so stale localStorage can't flash the landing
  // before the bridge redirects an unauthenticated browser to /login.
  const [authChecked, setAuthChecked] = useState(!AUTH_LIVE);

  // Load trips + bills from the API once the client is mounted.
  useEffect(() => {
    void hydrate();
    void hydrateEat();
  }, [hydrate, hydrateEat]);

  // Live auth: the Supabase session is the source of truth. On each route,
  // ask the server who we are:
  //  • authenticated  → mirror the profile into the client store (so a fresh
  //    browser with a valid session isn't bounced), and
  //  • NOT authenticated → clear any stale local "ready" flag and kick to
  //    /login (covers expired/signed-out sessions where localStorage lied).
  // Skipped entirely in mock mode.
  useEffect(() => {
    if (!AUTH_LIVE || !mounted) return;
    const isPublic = pathname === "/login" || pathname === "/onboarding" || pathname === "/";
    let cancelled = false;
    void (async () => {
      try {
        const res = (await apiGet("/session")) as {
          user: {
            displayName: string;
            countryCode: string | null;
            defaultCurrencyCode: string | null;
            email: string | null;
          } | null;
        };
        if (cancelled) return;
        if (res.user) {
          if (!useSessionStore.getState().profileReady) {
            setupProfile({
              name: res.user.displayName,
              email: res.user.email ?? undefined,
              country: res.user.countryCode ?? "TH",
              currency: (res.user.defaultCurrencyCode ?? "THB") as CurrencyCode,
            });
          }
          setAuthChecked(true); // authed → allow protected content to render
        } else if (!isPublic) {
          // No server session → drop stale local state and send to login.
          // Leave authChecked false so nothing protected paints before we leave.
          if (useSessionStore.getState().profileReady) logout();
          router.replace(`/login?next=${encodeURIComponent(pathname)}`);
        } else {
          setAuthChecked(true); // anon on a public route — fine to render
        }
      } catch {
        // Network/refresh error — fail open so the app isn't stuck blank.
        if (!cancelled) setAuthChecked(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mounted, pathname, setupProfile, logout, router]);

  // First-run gate (MOCK mode only): an unconfigured browser must set up a
  // profile first. In live mode the session bridge above is the sole authority
  // (gating on the async session check, not on possibly-stale localStorage), so
  // this stays off to avoid racing it and bouncing a freshly-authed browser.
  useEffect(() => {
    if (!mounted || AUTH_LIVE) return;
    const isPublic = pathname === "/login" || pathname === "/onboarding" || pathname === "/";
    const isJoin = pathname.endsWith("/join");
    if (!profileReady && !isPublic && !isJoin) router.replace("/login");
  }, [mounted, profileReady, pathname, router]);

  // Static, store-independent placeholder so SSR and first client render agree.
  if (!mounted) return <div className="min-h-screen bg-canvas" />;

  const isPublic = pathname === "/login" || pathname === "/onboarding" || pathname === "/";

  // Live: hold protected routes on a neutral canvas until the session check
  // resolves — no landing flash before an unauthenticated browser is redirected.
  if (AUTH_LIVE && !authChecked && !isPublic) return <div className="min-h-screen bg-canvas" />;

  // Login, onboarding, and the redirect-only root render full-bleed (no shell).
  if (isPublic) return <>{children}</>;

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
