"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowRight, ChevronLeft, Plus, Settings, Share2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { balances, transfers, tripTotal } from "@/lib/split";
import { fmt } from "@/lib/currency";
import { CURRENT_USER_ID } from "@/lib/constants";
import { Avatar } from "@/components/ui/primitives";
import { ExpenseCard } from "@/components/trips/ExpenseCard";
import { MemberRow } from "@/components/trips/MemberRow";
import { useTripsStore } from "@/stores/tripsStore";

type Tab = "expenses" | "balances" | "members";

export default function TripDetailPage() {
  const router = useRouter();
  const tripId = String(useParams().id);
  const trip = useTripsStore((s) => s.trips.find((t) => t.id === tripId));
  const settled = useTripsStore((s) => s.settled);
  const toggleSettle = useTripsStore((s) => s.toggleSettle);
  const [tab, setTab] = useState<Tab>("expenses");

  useEffect(() => {
    if (!trip) router.replace("/trips");
  }, [trip, router]);

  if (!trip) return null;

  const total = tripTotal(trip);
  const bal = balances(trip);
  const meNet = Math.round(bal[CURRENT_USER_ID] ?? 0);
  const trs = transfers(trip);
  const allSettled = trs.length === 0 || trs.every((tr) => settled[`${trip.id}:${tr.from}>${tr.to}`]);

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
            <button
              type="button"
              aria-label="ตั้งค่าทริป"
              onClick={() => router.push(`/trips/${trip.id}/settings`)}
              className="w-10 h-10 rounded-full bg-white/[0.14] flex items-center justify-center text-panel"
            >
              <Settings size={19} strokeWidth={2} />
            </button>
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
            const key = `${trip.id}:${tr.from}>${tr.to}`;
            const done = !!settled[key];
            if (!from || !to) return null;
            return (
              <div
                key={key}
                className={cn(
                  "flex items-center gap-[9px] bg-card border border-line rounded-[14px] px-3.5 py-3 mb-[9px]",
                  done && "opacity-60",
                )}
              >
                <Avatar color={from.color} initial={from.initial} size={34} />
                <ArrowRight size={20} strokeWidth={1.8} className="text-muted shrink-0" />
                <Avatar color={to.color} initial={to.initial} size={34} />
                <div className="flex-1 text-right">
                  <div className={cn("text-[15px] font-bold", done ? "text-muted line-through" : "text-ink")}>
                    {fmt(tr.amount, trip.currency)}
                  </div>
                  <div className="text-[11px] text-muted">
                    {from.name} → {to.name}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toggleSettle(key)}
                  className={cn(
                    "shrink-0 text-[12.5px] font-semibold px-3 py-[7px] rounded-full",
                    done ? "bg-green-tint text-green-dark" : "bg-ink text-panel",
                  )}
                >
                  {done ? "✓" : "จบ"}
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
    </div>
  );
}
