"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowRight, ChevronLeft, Plus, Settings, Share2, Trash2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { amOwner, balances, effMe, transfers, tripCurs, tripTotal } from "@/lib/split";
import { fmt, rateOn } from "@/lib/currency";
import { uid } from "@/lib/id";
import { Avatar } from "@/components/ui/primitives";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { ExpenseCard } from "@/components/trips/ExpenseCard";
import { MemberRow } from "@/components/trips/MemberRow";
import { useTripsStore } from "@/stores/tripsStore";
import { useSessionStore } from "@/stores/sessionStore";
import type { CurrencyCode } from "@/lib/types";

type Tab = "expenses" | "balances" | "members";
interface PayTarget {
  from: string;
  to: string;
  remain: number;
}

export default function TripDetailPage() {
  const router = useRouter();
  const tripId = String(useParams().id);
  const trip = useTripsStore((s) => s.trips.find((t) => t.id === tripId));
  const recordPayment = useTripsStore((s) => s.recordPayment);
  const deletePayment = useTripsStore((s) => s.deletePayment);
  const joinedAs = useSessionStore((s) => s.joinedAs);
  const hydrated = useTripsStore((s) => s.hydrated);
  const [tab, setTab] = useState<Tab>("expenses");

  const [payFor, setPayFor] = useState<PayTarget | null>(null);
  const [payMode, setPayMode] = useState<"full" | "custom">("full");
  const [payAmount, setPayAmount] = useState("");
  const [payCur, setPayCur] = useState<CurrencyCode>("THB");
  const [payNote, setPayNote] = useState("");

  useEffect(() => {
    if (hydrated && !trip) router.replace("/trips");
  }, [hydrated, trip, router]);

  if (!trip) return null;

  const me = effMe(trip, joinedAs);
  const owner = amOwner(trip, joinedAs);
  const meMember = trip.members.find((m) => m.id === me);
  const total = tripTotal(trip);
  const bal = balances(trip);
  const meNet = Math.round(bal[me] ?? 0);
  const trs = transfers(trip);
  const allSettled = trs.length === 0;
  const payments = trip.payments ?? [];

  // FX helpers (today's rate) for converting a foreign repayment to trip base.
  const curToBase = (v: number, cur: CurrencyCode) => (v * rateOn(cur)) / rateOn(trip.currency);
  const baseToCur = (v: number, cur: CurrencyCode) => (v * rateOn(trip.currency)) / rateOn(cur);

  const openPay = (tr: PayTarget) => {
    setPayFor(tr);
    setPayMode("full");
    setPayAmount("");
    setPayCur(trip.currency);
    setPayNote("");
  };
  const closePay = () => setPayFor(null);

  const rawAmount = parseFloat(payAmount) || 0;
  const payCanSave = payFor ? (payMode === "full" ? payFor.remain > 0 : rawAmount > 0) : false;

  const savePayment = () => {
    if (!payFor || !payCanSave) return;
    const amountBase = payMode === "full" ? payFor.remain : curToBase(rawAmount, payCur);
    if (!(amountBase > 0)) return;
    const raw = payMode === "full" ? baseToCur(payFor.remain, payCur) : rawAmount;
    recordPayment(trip.id, {
      id: uid("p"),
      from: payFor.from,
      to: payFor.to,
      amount: amountBase,
      cur: payCur,
      raw: Math.round(raw),
      note: payNote.trim() || undefined,
    });
    closePay();
  };

  const tabBtn = (t: Tab, label: string) => (
    <button
      type="button"
      onClick={() => setTab(t)}
      className={cn(
        "flex-1 rounded-[11px] py-2.5 text-[13.5px] font-semibold",
        tab === t ? "bg-ink text-panel" : "bg-card text-secondary border border-line",
      )}
    >
      {label}
    </button>
  );

  const fromMember = payFor ? trip.members.find((m) => m.id === payFor.from) : undefined;
  const toMember = payFor ? trip.members.find((m) => m.id === payFor.to) : undefined;

  return (
    <div className="animate-fade-in-fast pb-[110px]">
      {/* Green header */}
      <div className="bg-green text-panel pt-[52px] px-4 pb-4 dt:pt-9 dt:px-[34px] dt:pb-[22px]">
        <div className="flex items-center justify-between">
          <button
            type="button"
            aria-label="ย้อนกลับ"
            onClick={() => router.push("/trips")}
            className="w-10 h-10 rounded-full bg-white/[0.14] flex items-center justify-center text-panel"
          >
            <ChevronLeft size={20} strokeWidth={2.2} />
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              aria-label="เชิญเพื่อน"
              onClick={() => router.push(`/trips/${trip.id}/invite`)}
              className="w-10 h-10 rounded-full bg-white/[0.14] flex items-center justify-center text-panel"
            >
              <Share2 size={19} strokeWidth={2} />
            </button>
            {owner ? (
              <button
                type="button"
                aria-label="ตั้งค่าทริป"
                onClick={() => router.push(`/trips/${trip.id}/settings`)}
                className="w-10 h-10 rounded-full bg-white/[0.14] flex items-center justify-center text-panel"
              >
                <Settings size={19} strokeWidth={2} />
              </button>
            ) : null}
          </div>
        </div>
        <div className="mt-4">
          <div className="text-[25px] font-bold">{trip.name}</div>
          <div className="text-[13px] opacity-75 mt-[3px]">{trip.meta}</div>
        </div>
        <div className="flex gap-2.5 mt-[18px]">
          <div className="flex-1 bg-white/[0.12] rounded-[14px] px-3.5 py-3">
            <div className="text-[12px] opacity-75">ยอดรวม</div>
            <div className="text-[19px] font-bold mt-0.5">{fmt(total, trip.currency)}</div>
          </div>
          <div className="flex-1 bg-white/[0.12] rounded-[14px] px-3.5 py-3">
            <div className="text-[12px] opacity-75">{meNet >= 0 ? "คุณต้องได้คืน" : "คุณต้องจ่าย"}</div>
            <div className="text-[19px] font-bold mt-0.5">{fmt(Math.abs(meNet), trip.currency)}</div>
          </div>
        </div>
      </div>

      {/* Joined-as banner (non-owner guest) */}
      {!owner && meMember ? (
        <div className="mx-4 dt:mx-7 mt-3 bg-green-tint text-green-dark rounded-[13px] px-3.5 py-2.5">
          <div className="text-[13px] font-semibold">คุณเข้าร่วมในชื่อ {meMember.name}</div>
          <div className="text-[11.5px] text-green-sub mt-0.5">
            {meMember.role ?? "สมาชิก"} · เลือกรายการที่คุณร่วมจ่ายได้เลย
          </div>
        </div>
      ) : null}

      {/* Sticky tabs */}
      <div className="sticky top-0 z-10 bg-panel flex gap-1.5 px-4 dt:px-7 pt-3.5 pb-1">
        {tabBtn("expenses", "ค่าใช้จ่าย")}
        {tabBtn("balances", "สรุปยอด")}
        {tabBtn("members", "สมาชิก")}
      </div>

      {/* Expenses tab */}
      {tab === "expenses" ? (
        <div className="px-4 dt:px-7 pt-2">
          {trip.expenses.length === 0 ? (
            <div className="text-center py-12 px-5 text-muted">
              <div className="text-[15px] font-semibold text-secondary">ยังไม่มีค่าใช้จ่าย</div>
              <div className="text-[13px] mt-1">กดปุ่มด้านล่างเพื่อเพิ่มรายการแรก</div>
            </div>
          ) : (
            <div className="dt:grid dt:grid-cols-2 dt:gap-[14px] dt:items-start">
              {trip.expenses.map((e) => (
                <ExpenseCard
                  key={e.id}
                  trip={trip}
                  expense={e}
                  onOpen={() => router.push(`/trips/${trip.id}/split/${e.id}`)}
                />
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* Balances tab */}
      {tab === "balances" ? (
        <div className="px-4 dt:px-7 pt-2">
          <div className="text-[13px] font-semibold text-secondary mx-0.5 mt-1.5 mb-2.5">ยอดสุทธิของแต่ละคน</div>
          <div className="bg-card border border-line rounded-[16px] px-3.5 py-1.5 mb-[18px]">
            {trip.members.map((m, i) => {
              const n = Math.round(bal[m.id] ?? 0);
              const sign = n > 0 ? "+" : n < 0 ? "-" : "";
              return (
                <div
                  key={m.id}
                  className={cn(
                    "flex items-center gap-3 py-[11px]",
                    i < trip.members.length - 1 && "border-b border-divider-thin",
                  )}
                >
                  <Avatar color={m.color} initial={m.initial} size={34} />
                  <div className="flex-1 text-[14.5px] font-medium">{m.name}</div>
                  <div
                    className={cn(
                      "text-[14.5px] font-bold",
                      n > 0 ? "text-green" : n < 0 ? "text-terracotta" : "text-muted",
                    )}
                  >
                    {sign}
                    {fmt(Math.abs(n), trip.currency)}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="text-[13px] font-semibold text-secondary mx-0.5 mb-2.5">โอนใครเท่าไหร่ให้จบ</div>
          {trs.map((tr) => {
            const from = trip.members.find((m) => m.id === tr.from);
            const to = trip.members.find((m) => m.id === tr.to);
            if (!from || !to) return null;
            return (
              <div
                key={`${tr.from}>${tr.to}`}
                className="flex items-center gap-[9px] bg-card border border-line rounded-[14px] px-3.5 py-3 mb-[9px]"
              >
                <Avatar color={from.color} initial={from.initial} size={34} />
                <ArrowRight size={20} strokeWidth={1.8} className="text-muted shrink-0" />
                <Avatar color={to.color} initial={to.initial} size={34} />
                <div className="flex-1 text-right">
                  <div className="text-[15px] font-bold text-ink">{fmt(tr.amount, trip.currency)}</div>
                  <div className="text-[11px] text-muted">
                    {from.name} → {to.name}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openPay({ from: tr.from, to: tr.to, remain: tr.amount })}
                  className="shrink-0 text-[12.5px] font-semibold px-3.5 py-[7px] rounded-full bg-ink text-panel"
                >
                  จ่ายคืน
                </button>
              </div>
            );
          })}
          {allSettled ? (
            <div className="text-center py-8 px-5 bg-green-tint rounded-[16px] text-green-dark">
              <div className="text-[15px] font-bold">เคลียร์ครบแล้ว 🎉</div>
              <div className="text-[13px] mt-1 text-green-sub">ไม่มียอดค้างระหว่างสมาชิก</div>
            </div>
          ) : null}

          {/* Repayment history */}
          {payments.length > 0 ? (
            <div className="mt-6">
              <div className="text-[13px] font-semibold text-secondary mx-0.5 mb-2.5">ประวัติการจ่ายคืน</div>
              <div className="bg-card border border-line rounded-[16px] px-3.5 py-1.5">
                {payments.map((p, i) => {
                  const from = trip.members.find((m) => m.id === p.from);
                  const to = trip.members.find((m) => m.id === p.to);
                  return (
                    <div
                      key={p.id}
                      className={cn(
                        "flex items-center gap-2.5 py-[11px]",
                        i < payments.length - 1 && "border-b border-divider-thin",
                      )}
                    >
                      <Avatar color={from?.color ?? "#999"} initial={from?.initial ?? "?"} size={28} />
                      <ArrowRight size={16} strokeWidth={1.8} className="text-muted shrink-0" />
                      <Avatar color={to?.color ?? "#999"} initial={to?.initial ?? "?"} size={28} />
                      <div className="flex-1 min-w-0">
                        <div className="text-[14px] font-semibold text-ink">{fmt(p.amount, trip.currency)}</div>
                        <div className="text-[11px] text-muted truncate">
                          {p.cur !== trip.currency && p.raw ? `จ่ายเป็น ${fmt(p.raw, p.cur)}` : p.note || "จ่ายคืนแล้ว"}
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label="ลบ"
                        onClick={() => deletePayment(trip.id, p.id)}
                        className="shrink-0 text-muted p-1.5"
                      >
                        <Trash2 size={16} strokeWidth={1.8} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Members tab */}
      {tab === "members" ? (
        <div className="px-4 dt:px-7 pt-2">
          <div className="bg-card border border-line rounded-[16px] px-3.5 py-1.5 mb-3.5">
            {trip.members.map((m, i) => (
              <MemberRow key={m.id} member={m} last={i === trip.members.length - 1} />
            ))}
          </div>
          <button
            type="button"
            onClick={() => router.push(`/trips/${trip.id}/invite`)}
            className="w-full bg-green-tint text-green-dark rounded-[14px] py-3.5 text-[14.5px] font-semibold flex items-center justify-center gap-2"
          >
            <Plus size={18} strokeWidth={2} />
            เชิญเพื่อนเข้าทริป
          </button>
        </div>
      ) : null}

      {/* Persistent add-expense bar */}
      <button
        type="button"
        onClick={() => router.push(`/trips/${trip.id}/add`)}
        className="ts-fixed fixed bottom-6 z-20 w-[calc(100%-32px)] max-w-[420px] bg-ink text-panel rounded-[16px] p-4 text-[15.5px] font-semibold flex items-center justify-center gap-2.5 shadow-[0_8px_24px_rgba(29,28,25,0.26)]"
      >
        <Plus size={19} strokeWidth={2.2} />
        เพิ่มค่าใช้จ่าย
      </button>

      {/* Repayment modal */}
      <BottomSheet open={!!payFor} onClose={closePay}>
        {payFor && fromMember && toMember ? (
          <div>
            <div className="text-[17px] font-bold text-ink">บันทึกการจ่ายคืน</div>
            <div className="text-[13px] text-secondary mt-0.5">
              {fromMember.name} → {toMember.name}
            </div>
            <div className="text-[12px] text-muted mt-1">ค้างอยู่ {fmt(payFor.remain, trip.currency)}</div>

            <div className="flex gap-2 mt-4">
              <button
                type="button"
                onClick={() => setPayMode("full")}
                className={cn(
                  "flex-1 rounded-[12px] py-2.5 text-[13.5px] font-semibold border-[1.5px]",
                  payMode === "full" ? "bg-green-tint border-green text-green-dark" : "bg-inset border-line text-secondary",
                )}
              >
                จ่ายเต็มยอด
              </button>
              <button
                type="button"
                onClick={() => setPayMode("custom")}
                className={cn(
                  "flex-1 rounded-[12px] py-2.5 text-[13.5px] font-semibold border-[1.5px]",
                  payMode === "custom" ? "bg-green-tint border-green text-green-dark" : "bg-inset border-line text-secondary",
                )}
              >
                ระบุจำนวน
              </button>
            </div>

            {payMode === "custom" ? (
              <div className="mt-3.5">
                <div className="flex items-end gap-3">
                  <div className="flex-1">
                    <div className="text-[11px] text-muted mb-1">จำนวน</div>
                    <input
                      value={payAmount}
                      onChange={(e) => setPayAmount(e.target.value.replace(/[^0-9.]/g, ""))}
                      inputMode="decimal"
                      placeholder="0"
                      className="w-full text-[22px] font-bold border-b-2 border-line-underline pb-1.5 bg-transparent"
                    />
                  </div>
                  <div>
                    <div className="text-[11px] text-muted mb-1">จ่ายเป็นสกุล</div>
                    <div className="flex flex-wrap gap-[5px]">
                      {tripCurs(trip).map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setPayCur(c)}
                          className={cn(
                            "px-2.5 py-1.5 rounded-[8px] text-[12px] font-bold border-[1.5px]",
                            c === payCur ? "bg-green text-panel border-green" : "bg-inset border-line text-secondary",
                          )}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                {payCur !== trip.currency && rawAmount > 0 ? (
                  <div className="text-[12px] text-muted mt-2">
                    ≈ {fmt(curToBase(rawAmount, payCur), trip.currency)}
                  </div>
                ) : null}
                <div className="text-[11.5px] text-muted mt-2">
                  จ่ายบางส่วนได้ — ยอดค้างจะลดลงตามจำนวนที่บันทึก
                </div>
              </div>
            ) : null}

            <div className="mt-3.5">
              <div className="text-[11px] text-muted mb-1">โน้ต (ถ้ามี)</div>
              <input
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                placeholder="เช่น โอนพร้อมเพย์แล้ว / จ่ายสด"
                className="w-full text-[14px] border-b-2 border-line-underline pb-2 bg-transparent"
              />
            </div>

            <div className="flex gap-2.5 mt-5">
              <button
                type="button"
                onClick={closePay}
                className="flex-1 rounded-[13px] py-3 text-[14.5px] font-semibold bg-inset border border-line text-secondary"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={savePayment}
                disabled={!payCanSave}
                className={cn(
                  "flex-1 rounded-[13px] py-3 text-[14.5px] font-semibold",
                  payCanSave ? "bg-ink text-panel" : "bg-edge text-muted",
                )}
              >
                บันทึก
              </button>
            </div>
          </div>
        ) : null}
      </BottomSheet>
    </div>
  );
}
