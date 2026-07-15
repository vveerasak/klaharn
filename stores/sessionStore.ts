"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { CurrencyCode, Profile } from "@/lib/types";
import { SEED_PROFILE } from "@/lib/seed";
import { findCountry } from "@/lib/countries";

interface SessionState {
  loggedIn: boolean;
  profile: Profile;
  profileCountryQuery: string;
  login: () => void;
  logout: () => void;
  setProfileCountry: (code: string) => void;
  setProfileCurrency: (cur: CurrencyCode) => void;
  setProfileCountryQuery: (q: string) => void;
}

export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      loggedIn: false,
      profile: SEED_PROFILE,
      profileCountryQuery: "",
      login: () => set({ loggedIn: true }),
      logout: () => set({ loggedIn: false }),
      setProfileCountry: (code) =>
        set((s) => {
          const c = findCountry(code);
          return {
            profile: {
              ...s.profile,
              country: code,
              currency: c ? c.cur : s.profile.currency,
            },
            profileCountryQuery: "",
          };
        }),
      setProfileCurrency: (cur) =>
        set((s) => ({ profile: { ...s.profile, currency: cur } })),
      setProfileCountryQuery: (q) => set({ profileCountryQuery: q }),
    }),
    {
      name: "klaharn-session",
      partialize: (s) => ({ loggedIn: s.loggedIn, profile: s.profile }),
    },
  ),
);
