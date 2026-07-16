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
        const list = (await apiGet("/bills")) as { data: { id: string }[] };
        const eatBills = await Promise.all(list.data.map((b) => fetchBill(b.id)));
        set({ eatBills, eatHydrated: true });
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
      await apiPatch(`/bills/${billId}`, body);

      // 2. add any brand-new members (ids the server doesn't know yet)
      if (patch.members) {
        for (const m of patch.members) {
          if (!memberIds.has(m.id)) {
            await apiPost(`/bills/${billId}/members`, {
              name: m.name,
              initial: m.initial,
              color: m.color,
              status: m.status,
            });
          }
        }
      }

      // 3. reconcile items: delete removed, patch existing, add new
      if (patch.items) {
        const prev = existing?.items ?? [];
        const nextIds = new Set(patch.items.map((it) => it.id));
        for (const old of prev) {
          if (!nextIds.has(old.id)) await apiDelete(`/bills/${billId}/items/${old.id}`);
        }
        for (const it of patch.items) {
          if (prev.some((p) => p.id === it.id)) {
            await apiPatch(`/bills/${billId}/items/${it.id}`, {
              name: it.name,
              priceMinor: toMinorNum(it.price, cur),
              alcohol: it.alcohol,
            });
          } else {
            await apiPost(`/bills/${billId}/items`, billItemBody(it, cur));
          }
        }
      }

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
      await apiPatch(`/bills/${billId}`, body);
      await refetchBill(billId);
    },

    addBillMember: async (billId, member) => {
      const created = (await apiPost(`/bills/${billId}/members`, {
        name: member.name,
        initial: member.initial,
        color: member.color,
        status: "joined",
      })) as { id: string };
      await refetchBill(billId);
      return created.id;
    },

    claimBillMember: async (billId, memberId) => {
      await apiPatch(`/bills/${billId}/members/${memberId}`, { status: "joined" });
      await refetchBill(billId);
    },

    addBillItem: async (billId, item) => {
      await apiPost(`/bills/${billId}/items`, billItemBody(item, curOf(billId)));
      await refetchBill(billId);
    },

    editBillItem: async (billId, itemId, patch) => {
      const cur = curOf(billId);
      const body: Record<string, unknown> = {};
      if (patch.name !== undefined) body.name = patch.name;
      if (patch.price !== undefined) body.priceMinor = toMinorNum(patch.price, cur);
      if (patch.alcohol !== undefined) body.alcohol = patch.alcohol;
      await apiPatch(`/bills/${billId}/items/${itemId}`, body);
      await refetchBill(billId);
    },

    removeBillItem: async (billId, itemId) => {
      await apiDelete(`/bills/${billId}/items/${itemId}`);
      await refetchBill(billId);
    },
  };
});
