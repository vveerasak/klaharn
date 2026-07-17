"use client";

import { create } from "zustand";
import type { CurrencyCode, Expense, Member, Payment, Receipt, Trip } from "@/lib/types";
import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api/client";
import {
  expenseBody,
  expenseFromDTO,
  fromMinor,
  toMinorNum,
  tripFromDTO,
  type ExpenseDTO,
  type TripDTO,
} from "@/lib/api/adapt";

type Adjustments = Partial<
  Pick<
    Receipt,
    "discountType" | "foodDiscountPct" | "foodDiscount" | "discountSplit" | "serviceRate" | "vatRate"
  >
>;

/** Payment shape inside the settlements-view response (POST /settlements). */
type PaymentResponse = {
  id: string;
  fromMemberId: string;
  toMemberId: string;
  amountMinor: number;
  currency: CurrencyCode;
  rawAmountMinor: number;
  note?: string | null;
};

interface TripsState {
  trips: Trip[];
  hydrated: boolean;
  loading: boolean;
  hydrate: () => Promise<void>;
  refetch: (tripId: string) => Promise<void>;
  addTrip: (trip: Trip) => Promise<string>;
  addExpense: (tripId: string, expense: Expense) => Promise<void>;
  editExpense: (tripId: string, expenseId: string, patch: Omit<Expense, "id">) => Promise<void>;
  toggleClaim: (tripId: string, expenseId: string, itemId: string, memberId: string) => Promise<void>;
  setExpenseAdjustments: (tripId: string, expenseId: string, patch: Adjustments) => Promise<void>;
  recordPayment: (tripId: string, pay: Payment) => Promise<void>;
  deletePayment: (tripId: string, paymentId: string) => Promise<void>;
  addCurrency: (tripId: string, cur: CurrencyCode) => Promise<void>;
  removeCurrency: (tripId: string, cur: CurrencyCode) => Promise<void>;
  deleteTrip: (tripId: string) => Promise<void>;
  /** Pre-add a member (stays pending until they join); returns the created id. */
  addTripMember: (tripId: string, member: Member) => Promise<string>;
  /** Remove a member from a trip (owner action). Throws on PAYER_IN_USE etc. */
  removeTripMember: (tripId: string, memberId: string) => Promise<void>;
  /** Claim an existing (pre-added) member as yourself — marks them joined. */
  claimTripMember: (tripId: string, memberId: string) => Promise<void>;
  /** Join a trip as a new guest member; returns the created member id. */
  joinTrip: (tripId: string, member: Member) => Promise<string>;
}

async function fetchTrip(tripId: string): Promise<Trip> {
  return tripFromDTO((await apiGet(`/trips/${tripId}`)) as TripDTO);
}

export const useTripsStore = create<TripsState>()((set, get) => {
  const replace = (trip: Trip) =>
    set((s) => {
      const i = s.trips.findIndex((t) => t.id === trip.id);
      if (i === -1) return { trips: [trip, ...s.trips] };
      const next = s.trips.slice();
      next[i] = trip;
      return { trips: next };
    });

  const refetch = async (tripId: string) => {
    replace(await fetchTrip(tripId));
  };

  return {
    trips: [],
    hydrated: false,
    loading: false,

    hydrate: async () => {
      if (get().loading) return;
      set({ loading: true });
      try {
        // GET /trips returns full TripDTOs, so one request hydrates everything
        // (no per-trip GET fan-out).
        const list = (await apiGet("/trips")) as { data: TripDTO[] };
        set({ trips: list.data.map(tripFromDTO), hydrated: true });
      } catch (err) {
        console.error("[trips] hydrate failed:", err);
      } finally {
        set({ loading: false });
      }
    },

    refetch,

    addTrip: async (trip) => {
      const [owner, ...extras] = trip.members;
      const dto = (await apiPost("/trips", {
        name: trip.name,
        meta: trip.meta || undefined,
        baseCurrency: trip.currency,
        currencies: trip.currencies,
        icon: trip.icon,
        iconBg: trip.iconBg,
        ownerName: owner?.name,
        ownerInitial: owner?.initial,
      })) as TripDTO;
      let created = tripFromDTO(dto);
      // Members the creator pre-added at create time come in as pending. The
      // trip already exists at this point, so a failed member POST must not
      // abort the whole create (which would orphan the trip and duplicate it on
      // retry) — swallow per-member errors and land the user on the new trip.
      if (extras.length) {
        for (const m of extras) {
          try {
            await apiPost(`/trips/${created.id}/members`, {
              name: m.name,
              initial: m.initial,
              color: m.color,
            });
          } catch (err) {
            console.error("[trips] pre-add member during create failed:", err);
          }
        }
        try {
          created = await fetchTrip(created.id);
        } catch (err) {
          console.error("[trips] refetch after create failed:", err);
        }
      }
      replace(created);
      return created.id;
    },

    addExpense: async (tripId, expense) => {
      // Optimistic: show the expense (and its effect on balances) immediately,
      // then reconcile with the server (real id, fx snapshot, computed balances).
      set((s) => {
        const i = s.trips.findIndex((t) => t.id === tripId);
        if (i === -1) return {};
        const next = s.trips.slice();
        next[i] = { ...next[i], expenses: [...next[i].expenses, expense] };
        return { trips: next };
      });
      try {
        const dto = (await apiPost(`/trips/${tripId}/expenses`, expenseBody(expense))) as ExpenseDTO;
        // Replace the optimistic expense with the server one so its (and its
        // items') real ids land — no full-trip refetch.
        const real = expenseFromDTO(dto);
        set((s) => ({
          trips: s.trips.map((t) =>
            t.id !== tripId
              ? t
              : { ...t, expenses: t.expenses.map((e) => (e.id === expense.id ? real : e)) },
          ),
        }));
      } catch (err) {
        console.error("[trips] addExpense failed, reconciling:", err);
        set((s) => ({
          trips: s.trips.map((t) =>
            t.id !== tripId ? t : { ...t, expenses: t.expenses.filter((e) => e.id !== expense.id) },
          ),
        }));
        await refetch(tripId).catch(() => {});
        throw err;
      }
    },

    editExpense: async (tripId, expenseId, patch) => {
      // Optimistic replace, then reconcile.
      set((s) => {
        const i = s.trips.findIndex((t) => t.id === tripId);
        if (i === -1) return {};
        const next = s.trips.slice();
        next[i] = {
          ...next[i],
          expenses: next[i].expenses.map((e) => (e.id === expenseId ? { ...patch, id: expenseId } : e)),
        };
        return { trips: next };
      });
      // Optimistic state already reflects the edit and the client recomputes the
      // split locally — only reconcile if the write fails (no success-path GET).
      try {
        await apiPatch(`/trips/${tripId}/expenses/${expenseId}`, expenseBody(patch));
      } catch (e) {
        console.error("[trips] editExpense failed, reconciling:", e);
        await refetch(tripId).catch(() => {});
        throw e;
      }
    },

    toggleClaim: async (tripId, expenseId, itemId, memberId) => {
      const t = get().trips.find((x) => x.id === tripId);
      const item = t?.expenses.find((e) => e.id === expenseId)?.items.find((i) => i.id === itemId);
      if (!item) return;
      const on = !item.claimedBy.includes(memberId);
      // Optimistic: the claim + recomputed split update instantly; only reconcile
      // if the write fails (claims feed the client-side breakdown, no per-tap GET).
      set((s) => ({
        trips: s.trips.map((tr) =>
          tr.id !== tripId
            ? tr
            : {
                ...tr,
                expenses: tr.expenses.map((e) =>
                  e.id !== expenseId
                    ? e
                    : {
                        ...e,
                        items: e.items.map((it) =>
                          it.id !== itemId
                            ? it
                            : {
                                ...it,
                                claimedBy: on
                                  ? [...it.claimedBy, memberId]
                                  : it.claimedBy.filter((x) => x !== memberId),
                              },
                        ),
                      },
                ),
              },
        ),
      }));
      const path = `/trips/${tripId}/expenses/${expenseId}/items/${itemId}/claims/${memberId}`;
      try {
        if (on) await apiPost(path);
        else await apiDelete(path);
      } catch (e) {
        console.error("[trips] toggleClaim failed, reconciling:", e);
        await refetch(tripId).catch(() => {});
      }
    },

    setExpenseAdjustments: async (tripId, expenseId, patch) => {
      const t = get().trips.find((x) => x.id === tripId);
      const e = t?.expenses.find((x) => x.id === expenseId);
      const cur = (e?.currency ?? "THB") as CurrencyCode;
      const n = (v: number | string | undefined): number => parseFloat(String(v ?? "")) || 0;
      const body: Record<string, unknown> = {};
      if (patch.discountType !== undefined) body.discountType = patch.discountType;
      if (patch.discountSplit !== undefined) body.discountSplit = patch.discountSplit;
      if (patch.foodDiscountPct !== undefined) body.foodDiscountPctBps = Math.round(n(patch.foodDiscountPct) * 100);
      if (patch.foodDiscount !== undefined) body.foodDiscountMinor = toMinorNum(n(patch.foodDiscount), cur);
      if (patch.serviceRate !== undefined) body.serviceRateBps = Math.round(n(patch.serviceRate) * 100);
      if (patch.vatRate !== undefined) body.vatRateBps = Math.round(n(patch.vatRate) * 100);
      // Optimistic: merge the adjustment fields locally (client recomputes the
      // breakdown); reconcile only on failure.
      set((s) => ({
        trips: s.trips.map((tr) =>
          tr.id !== tripId
            ? tr
            : { ...tr, expenses: tr.expenses.map((ex) => (ex.id === expenseId ? { ...ex, ...patch } : ex)) },
        ),
      }));
      try {
        await apiPatch(`/trips/${tripId}/expenses/${expenseId}`, body);
      } catch (err) {
        console.error("[trips] setExpenseAdjustments failed, reconciling:", err);
        await refetch(tripId).catch(() => {});
        throw err;
      }
    },

    recordPayment: async (tripId, pay) => {
      const base = (get().trips.find((t) => t.id === tripId)?.currency ?? "THB") as CurrencyCode;
      // The POST returns the authoritative settlements view (ids + FX-converted
      // amounts) — map its payments straight into the store instead of a refetch.
      const view = (await apiPost(`/trips/${tripId}/settlements`, {
        fromMemberId: pay.from,
        toMemberId: pay.to,
        currency: pay.cur,
        rawAmountMinor: toMinorNum(pay.raw, pay.cur),
        note: pay.note,
      })) as { payments: PaymentResponse[] };
      set((s) => ({
        trips: s.trips.map((t) =>
          t.id !== tripId
            ? t
            : {
                ...t,
                payments: view.payments.map((p) => ({
                  id: p.id,
                  from: p.fromMemberId,
                  to: p.toMemberId,
                  amount: fromMinor(p.amountMinor, base),
                  cur: p.currency,
                  raw: fromMinor(p.rawAmountMinor, p.currency),
                  note: p.note ?? undefined,
                })),
              },
        ),
      }));
    },

    deletePayment: async (tripId, paymentId) => {
      // Optimistic remove; balances recompute locally. Reconcile only on failure.
      set((s) => ({
        trips: s.trips.map((t) =>
          t.id !== tripId ? t : { ...t, payments: (t.payments ?? []).filter((p) => p.id !== paymentId) },
        ),
      }));
      try {
        await apiDelete(`/trips/${tripId}/settlements/${paymentId}`);
      } catch (e) {
        console.error("[trips] deletePayment failed, reconciling:", e);
        await refetch(tripId).catch(() => {});
        throw e;
      }
    },

    addCurrency: async (tripId, cur) => {
      // POST returns the updated trip — replace directly (no extra refetch GET).
      replace(tripFromDTO((await apiPost(`/trips/${tripId}/currencies`, { currency: cur })) as TripDTO));
    },

    removeCurrency: async (tripId, cur) => {
      replace(tripFromDTO((await apiDelete(`/trips/${tripId}/currencies/${cur}`)) as TripDTO));
    },

    deleteTrip: async (tripId) => {
      await apiDelete(`/trips/${tripId}`);
      set((s) => ({ trips: s.trips.filter((t) => t.id !== tripId) }));
    },

    addTripMember: async (tripId, member) => {
      // Optimistic add, then swap the client id for the server id — no refetch.
      set((s) => ({
        trips: s.trips.map((t) => (t.id !== tripId ? t : { ...t, members: [...t.members, member] })),
      }));
      try {
        const created = (await apiPost(`/trips/${tripId}/members`, {
          name: member.name,
          initial: member.initial,
          color: member.color,
        })) as { id: string };
        set((s) => ({
          trips: s.trips.map((t) =>
            t.id !== tripId
              ? t
              : { ...t, members: t.members.map((m) => (m.id === member.id ? { ...m, id: created.id } : m)) },
          ),
        }));
        return created.id;
      } catch (e) {
        console.error("[trips] addTripMember failed, reconciling:", e);
        set((s) => ({
          trips: s.trips.map((t) =>
            t.id !== tripId ? t : { ...t, members: t.members.filter((m) => m.id !== member.id) },
          ),
        }));
        await refetch(tripId).catch(() => {});
        throw e;
      }
    },

    removeTripMember: async (tripId, memberId) => {
      // Optimistic remove; reconcile on failure (e.g. server 409 PAYER_IN_USE).
      set((s) => ({
        trips: s.trips.map((t) =>
          t.id !== tripId ? t : { ...t, members: t.members.filter((m) => m.id !== memberId) },
        ),
      }));
      try {
        await apiDelete(`/trips/${tripId}/members/${memberId}`);
      } catch (e) {
        console.error("[trips] removeTripMember failed, reconciling:", e);
        await refetch(tripId).catch(() => {});
        throw e;
      }
    },

    claimTripMember: async (tripId, memberId) => {
      // Optimistic: mark the claimed member joined + mine; reconcile on failure.
      set((s) => ({
        trips: s.trips.map((t) =>
          t.id !== tripId
            ? t
            : {
                ...t,
                members: t.members.map((m) =>
                  m.id === memberId ? { ...m, status: "joined" as const, isMe: true } : m,
                ),
              },
        ),
      }));
      try {
        await apiPatch(`/trips/${tripId}/members/${memberId}`, { status: "joined" });
      } catch (e) {
        console.error("[trips] claimTripMember failed, reconciling:", e);
        await refetch(tripId).catch(() => {});
        throw e;
      }
    },

    joinTrip: async (tripId, member) => {
      const created = (await apiPost(`/trips/${tripId}/members`, {
        name: member.name,
        initial: member.initial,
        color: member.color,
      })) as { id: string };
      // API adds members as "pending"; a join means they're in.
      await apiPatch(`/trips/${tripId}/members/${created.id}`, { status: "joined" });
      await refetch(tripId);
      return created.id;
    },
  };
});
