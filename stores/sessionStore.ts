"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { CurrencyCode, Profile } from "@/lib/types";
import { findCountry } from "@/lib/countries";

/** A fresh browser has no identity yet — the onboarding flow fills this in. */
const BLANK_PROFILE: Profile = {
  name: "",
  fullName: "",
  email: "",
  country: "TH",
  currency: "THB",
};

interface SessionState {
  loggedIn: boolean;
  /** true once the user has completed first-run profile setup. */
  profileReady: boolean;
  profile: Profile;
  profileCountryQuery: string;
  /** Per-trip acting identity for a joined guest (tripId → memberId). */
  joinedAs: Record<string, string>;
  /** Per-bill acting identity for a joined guest (billId → memberId). */
  eatJoinedAs: Record<string, string>;
  login: () => void;
  logout: () => void;
  /** First-run setup: name + home country/currency. Marks the profile ready. */
  setupProfile: (input: {
    name: string;
    fullName?: string;
    email?: string;
    country: string;
    currency: CurrencyCode;
  }) => void;
  setProfileName: (name: string) => void;
  setProfileCountry: (code: string) => void;
  setProfileCurrency: (cur: CurrencyCode) => void;
  setProfileCountryQuery: (q: string) => void;
  setJoinedAs: (tripId: string, memberId: string) => void;
  setEatJoinedAs: (billId: string, memberId: string) => void;
}

export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      loggedIn: false,
      profileReady: false,
      profile: BLANK_PROFILE,
      profileCountryQuery: "",
      joinedAs: {},
      eatJoinedAs: {},
      login: () => set({ loggedIn: true }),
      logout: () =>
        set({
          loggedIn: false,
          profileReady: false,
          profile: BLANK_PROFILE,
          joinedAs: {},
          eatJoinedAs: {},
        }),
      setupProfile: ({ name, fullName, email, country, currency }) =>
        set({
          loggedIn: true,
          profileReady: true,
          profile: {
            name: name.trim(),
            fullName: (fullName ?? name).trim(),
            email: email ?? "",
            country,
            currency,
          },
          profileCountryQuery: "",
        }),
      setProfileName: (name) =>
        set((s) => ({ profile: { ...s.profile, name, fullName: name } })),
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
      setProfileCurrency: (cur) => set((s) => ({ profile: { ...s.profile, currency: cur } })),
      setProfileCountryQuery: (q) => set({ profileCountryQuery: q }),
      setJoinedAs: (tripId, memberId) =>
        set((s) => ({ joinedAs: { ...s.joinedAs, [tripId]: memberId } })),
      setEatJoinedAs: (billId, memberId) =>
        set((s) => ({ eatJoinedAs: { ...s.eatJoinedAs, [billId]: memberId } })),
    }),
    {
      name: "klaharn-session",
      partialize: (s) => ({
        loggedIn: s.loggedIn,
        profileReady: s.profileReady,
        profile: s.profile,
        joinedAs: s.joinedAs,
        eatJoinedAs: s.eatJoinedAs,
      }),
    },
  ),
);
