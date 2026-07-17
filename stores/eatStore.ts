"use client";

import { create } from "zustand";
import type { Bill, CurrencyCode, Item, Member, Receipt } from "@/lib/types";
import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from "@/lib/api/client";
import { billBody, billFromDTO, billItemBody, toMinorNum, type BillDTO } from "@/lib/api/adapt";

type Adjustments = Partial<
  Pick<
    Receipt,
    "discountType" | "foodDiscountPct" | "foodDiscount" | "discountSplit" | "serviceRate" | "vatRate"
  >
>;

interface EatState {
  eatBills: Bill[];
  eatHydrated: boolean;
  eatLoading: boolean;
  hydrateEat: () => Promise<void>;
  refetchBill: (billId: string) => Promise<void>;
  addBill: (bill: Bill) => Promise<string>;
  editBill: (billId: string, patch: Partial<Bill>) => Promise<void>;
  toggleClaim: (billId: string, itemId: string, memberId: string) => Promise<void>;
  setAdjustments: (billId: string, patch: Adjustments) => Promise<void>;
  addBillMember: (billId: string, member: Member) => Promise<string>;
  /** Claim an existing (pre-added) bill member as yourself — links + joins server-side. */
  claimBillMember: (billId: string, memberId: string) => Promise<void>;
  addBillItem: (billId: string, item: Item) => Promise<void>;
  editBillItem: (billId: string, itemId: string, patch: Partial<Item>) => Promise<void>;
  removeBillItem: (billId: string, itemId: string) => Promise<void>;
}

const num = (v: number | string | undefined): number => parseFloat(String(v ?? "")) || 0;

async function fetchBill(billId: string): Promise<Bill> {
  return billFromDTO((await apiGet(`/bills/${billId}`)) as BillDTO);
}

export const useEatStore = create<EatState>()((set, get) => {
  const replace = (bill: Bill) =>
    set((s) => {
      const i = s.eatBills.findIndex((b) => b.id === bill.id);
      if (i === -1) return { eatBills: [bill, ...s.eatBills] };
      const next = s.eatBills.slice();
      next[i] = bill;
      return { eatBills: next };
    });
  const refetchBill = async (billId: string) => replace(await fetchBill(billId));
  const curOf = (billId: string): CurrencyCode =>
    (get().eatBills.find((b) => b.id === billId)?.currency ?? "THB") as CurrencyCode;

  return {
    eatBills: [],
    eatHydrated: false,
    eatLoading: false,

    hydrateEat: async () => {
      if (get().eatLoading) return;
      set({ eatLoading: true });
      try {
        // GET /bills returns full BillDTOs, so one request hydrates everything
        // (no per-bill GET fan-out).
        const list = (await apiGet("/bills")) as { data: BillDTO[] };
        set({ eatBills: list.data.map(billFromDTO), eatHydrated: true });
      } catch (err) {
        console.error("[eat] hydrate failed:", err);
      } finally {
        set({ eatLoading: false });
      }
    },

    refetchBill,

    addBill: async (bill) => {
      const dto = (await apiPost("/bills", billBody(bill))) as BillDTO;
      const created = billFromDTO(dto);
      replace(created);
      return created.id;
    },

    editBill: async (billId, patch) => {
      const existing = get().eatBills.find((b) => b.id === billId);
      const cur = (patch.currency ?? existing?.currency ?? "THB") as CurrencyCode;

      // 1. scalar + receipt via updateBill (currency isn't updatable server-side)
      const body: Record<string, unknown> = {};
      if (patch.name !== undefined) body.name = patch.name;
      if (patch.icon !== undefined) body.icon = patch.icon;
      const memberIds = new Set(existing?.members.map((m) => m.id) ?? []);
      if (patch.paidBy !== undefined && memberIds.has(patch.paidBy)) body.paidByMemberId = patch.paidBy;
      if (patch.discountType !== undefined) body.discountType = patch.discountType;
      if (patch.discountSplit !== undefined) body.discountSplit = patch.discountSplit;
      if (patch.foodDiscountPct !== undefined) body.foodDiscountPctBps = Math.round(num(patch.foodDiscountPct) * 100);
      if (patch.foodDiscount !== undefined) body.foodDiscountMinor = toMinorNum(num(patch.foodDiscount), cur);
      if (patch.serviceRate !== undefined) body.serviceRateBps = Math.round(num(patch.serviceRate) * 100);
      if (patch.vatRate !== undefined) body.vatRateBps = Math.round(num(patch.vatRate) * 100);

      // These writes touch independent rows (scalar patch, member adds, item
      // add/patch/delete), so fire them concurrently instead of one serial
      // round-trip each — a 10-item edit drops from ~12 sequential calls to one
      // batch. Only the trailing reconcile refetch waits on all of them.
      const ops: Promise<unknown>[] = [apiPatch(`/bills/${billId}`, body)];

      // add any brand-new members (ids the server doesn't know yet)
      if (patch.members) {
        for (const m of patch.members) {
          if (!memberIds.has(m.id)) {
            ops.push(
              apiPost(`/bills/${billId}/members`, {
                name: m.name,
                initial: m.initial,
                color: m.color,
                status: m.status,
              }),
            );
          }
        }
      }

      // reconcile items: delete removed, patch existing, add new
      if (patch.items) {
        const prev = existing?.items ?? [];
        const nextIds = new Set(patch.items.map((it) => it.id));
        for (const old of prev) {
          if (!nextIds.has(old.id)) ops.push(apiDelete(`/bills/${billId}/items/${old.id}`));
        }
        for (const it of patch.items) {
          if (prev.some((p) => p.id === it.id)) {
            ops.push(
              apiPatch(`/bills/${billId}/items/${it.id}`, {
                name: it.name,
                priceMinor: toMinorNum(it.price, cur),
                alcohol: it.alcohol,
              }),
            );
          } else {
            ops.push(apiPost(`/bills/${billId}/items`, billItemBody(it, cur)));
          }
        }
      }

      await Promise.all(ops);
      await refetchBill(billId);
    },

    toggleClaim: async (billId, itemId, memberId) => {
      const b = get().eatBills.find((x) => x.id === billId);
      const item = b?.items.find((i) => i.id === itemId);
      if (!item) return;
      const on = !item.claimedBy.includes(memberId);
      // Optimistic: flip the claim locally so the tap + recomputed split land
      // instantly. Claims drive the client-side breakdown, so no refetch is
      // needed per tap — only reconcile if the write actually fails.
      set((s) => ({
        eatBills: s.eatBills.map((bl) =>
          bl.id !== billId
            ? bl
            : {
                ...bl,
                items: bl.items.map((it) =>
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
      }));
      const path = `/bills/${billId}/items/${itemId}/claims/${memberId}`;
      try {
        if (on) await apiPut(path);
        else await apiDelete(path);
      } catch (e) {
        console.error("[eat] toggleClaim failed, reconciling:", e);
        await refetchBill(billId).catch(() => {});
      }
    },

    setAdjustments: async (billId, patch) => {
      const cur = curOf(billId);
      const body: Record<string, unknown> = {};
      if (patch.discountType !== undefined) body.discountType = patch.discountType;
      if (patch.discountSplit !== undefined) body.discountSplit = patch.discountSplit;
      if (patch.foodDiscountPct !== undefined) body.foodDiscountPctBps = Math.round(num(patch.foodDiscountPct) * 100);
      if (patch.foodDiscount !== undefined) body.foodDiscountMinor = toMinorNum(num(patch.foodDiscount), cur);
      if (patch.serviceRate !== undefined) body.serviceRateBps = Math.round(num(patch.serviceRate) * 100);
      if (patch.vatRate !== undefined) body.vatRateBps = Math.round(num(patch.vatRate) * 100);
      // PATCH returns the updated bill — replace directly (no extra refetch GET).
      replace(billFromDTO((await apiPatch(`/bills/${billId}`, body)) as BillDTO));
    },

    addBillMember: async (billId, member) => {
      // Optimistic add, then swap the client id for the server id — no refetch.
      set((s) => ({
        eatBills: s.eatBills.map((b) => (b.id !== billId ? b : { ...b, members: [...b.members, member] })),
      }));
      try {
        const created = (await apiPost(`/bills/${billId}/members`, {
          name: member.name,
          initial: member.initial,
          color: member.color,
          status: "joined",
        })) as { id: string };
        set((s) => ({
          eatBills: s.eatBills.map((b) =>
            b.id !== billId
              ? b
              : { ...b, members: b.members.map((m) => (m.id === member.id ? { ...m, id: created.id } : m)) },
          ),
        }));
        return created.id;
      } catch (e) {
        console.error("[eat] addBillMember failed, reconciling:", e);
        set((s) => ({
          eatBills: s.eatBills.map((b) =>
            b.id !== billId ? b : { ...b, members: b.members.filter((m) => m.id !== member.id) },
          ),
        }));
        await refetchBill(billId).catch(() => {});
        throw e;
      }
    },

    claimBillMember: async (billId, memberId) => {
      // Optimistic: mark the claimed member joined + mine; reconcile on failure.
      set((s) => ({
        eatBills: s.eatBills.map((b) =>
          b.id !== billId
            ? b
            : {
                ...b,
                members: b.members.map((m) =>
                  m.id === memberId ? { ...m, status: "joined" as const, isMe: true } : m,
                ),
              },
        ),
      }));
      try {
        await apiPatch(`/bills/${billId}/members/${memberId}`, { status: "joined" });
      } catch (e) {
        console.error("[eat] claimBillMember failed, reconciling:", e);
        await refetchBill(billId).catch(() => {});
        throw e;
      }
    },

    addBillItem: async (billId, item) => {
      // Optimistic add (breakdown recomputes locally), then swap the client id for
      // the server id so later edits/deletes hit the right row — no refetch GET.
      set((s) => ({
        eatBills: s.eatBills.map((b) => (b.id !== billId ? b : { ...b, items: [...b.items, item] })),
      }));
      try {
        const created = (await apiPost(`/bills/${billId}/items`, billItemBody(item, curOf(billId)))) as {
          id: string;
        };
        set((s) => ({
          eatBills: s.eatBills.map((b) =>
            b.id !== billId
              ? b
              : { ...b, items: b.items.map((it) => (it.id === item.id ? { ...it, id: created.id } : it)) },
          ),
        }));
      } catch (e) {
        console.error("[eat] addBillItem failed, reconciling:", e);
        set((s) => ({
          eatBills: s.eatBills.map((b) =>
            b.id !== billId ? b : { ...b, items: b.items.filter((it) => it.id !== item.id) },
          ),
        }));
        await refetchBill(billId).catch(() => {});
        throw e;
      }
    },

    editBillItem: async (billId, itemId, patch) => {
      const cur = curOf(billId);
      const body: Record<string, unknown> = {};
      if (patch.name !== undefined) body.name = patch.name;
      if (patch.price !== undefined) body.priceMinor = toMinorNum(patch.price, cur);
      if (patch.alcohol !== undefined) body.alcohol = patch.alcohol;
      // Optimistic field merge (breakdown recomputes locally); reconcile on failure.
      set((s) => ({
        eatBills: s.eatBills.map((b) =>
          b.id !== billId
            ? b
            : { ...b, items: b.items.map((it) => (it.id === itemId ? { ...it, ...patch } : it)) },
        ),
      }));
      try {
        await apiPatch(`/bills/${billId}/items/${itemId}`, body);
      } catch (e) {
        console.error("[eat] editBillItem failed, reconciling:", e);
        await refetchBill(billId).catch(() => {});
        throw e;
      }
    },

    removeBillItem: async (billId, itemId) => {
      // Optimistic remove; the breakdown recomputes locally. Reconcile on failure.
      set((s) => ({
        eatBills: s.eatBills.map((b) =>
          b.id !== billId ? b : { ...b, items: b.items.filter((it) => it.id !== itemId) },
        ),
      }));
      try {
        await apiDelete(`/bills/${billId}/items/${itemId}`);
      } catch (e) {
        console.error("[eat] removeBillItem failed, reconciling:", e);
        await refetchBill(billId).catch(() => {});
        throw e;
      }
    },
  };
});
