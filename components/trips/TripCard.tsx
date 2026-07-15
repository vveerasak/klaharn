"use client";

import type { Trip } from "@/lib/types";
import { tripTotal } from "@/lib/split";
import { fmt } from "@/lib/currency";
import { AvatarStack, StatusPill } from "@/components/ui/primitives";

export function TripCard({ trip, onOpen }: { trip: Trip; onOpen: () => void }) {
  const total = tripTotal(trip);
  const joined = trip.members.filter((m) => m.status === "joined").length;
  const pending = trip.members.length - joined;

  return (
    <button
      type="button"
      onClick={onOpen}
      className="w-full text-left block bg-card border border-line rounded-[18px] p-4 mb-3 dt:mb-0 animate-slide-up"
    >
      <div className="flex items-center gap-[13px]">
        <div
          style={{ background: trip.iconBg }}
          className="w-[46px] h-[46px] rounded-[14px] flex items-center justify-center text-[23px] shrink-0"
        >
          {trip.icon}
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[16px] font-semibold truncate">{trip.name}</div>
          <div className="text-[12.5px] text-muted mt-0.5">{trip.meta}</div>
        </div>
        <div className="text-right shrink-0">
          <div className="text-[16px] font-bold">{fmt(total, trip.currency)}</div>
          <div className="text-[11px] text-muted">รวมทั้งหมด</div>
        </div>
      </div>
      <div className="flex items-center justify-between mt-[13px] pt-[13px] border-t border-divider">
        <AvatarStack members={trip.members.slice(0, 4)} />
        <StatusPill tone={pending ? "pending" : "joined"}>
          {pending ? `${pending} คนยังไม่เข้าร่วม` : `${joined} คนพร้อม`}
        </StatusPill>
      </div>
    </button>
  );
}
