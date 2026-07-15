"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { Copy, Mail, QrCode } from "lucide-react";
import { BackHeader } from "@/components/ui/BackHeader";
import { MemberRow } from "@/components/trips/MemberRow";
import { cn } from "@/lib/cn";
import { useCopy } from "@/lib/useCopy";
import { useTripsStore } from "@/stores/tripsStore";

export default function InvitePage() {
  const router = useRouter();
  const tripId = String(useParams().id);
  const trip = useTripsStore((s) => s.trips.find((t) => t.id === tripId));
  const hydrated = useTripsStore((s) => s.hydrated);
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const link = `${origin}/trips/${tripId}/join`;
  const { copied, copy } = useCopy(link);

  useEffect(() => {
    if (hydrated && !trip) router.replace("/trips");
  }, [hydrated, trip, router]);

  if (!trip) return null;

  return (
    <div className="animate-fade-in min-h-screen bg-panel pb-10">
      <BackHeader title="เชิญเพื่อน" onBack={() => router.push(`/trips/${trip.id}`)} />

      <div className="px-4 dt:px-7 pt-1.5">
        {/* Green promo card */}
        <div className="bg-green text-panel rounded-[20px] p-[22px] mb-4">
          <div className="text-[16px] font-bold">แชร์ลิงก์ทริปนี้</div>
          <div className="text-[13px] opacity-80 mt-1 leading-[1.5]">
            เพื่อนกดลิงก์เข้ามาช่วยเติมค่าใช้จ่าย และเลือกเมนูที่ตัวเองกินได้ทันที ไม่ต้องสมัครสมาชิก
          </div>
          <div className="flex gap-2 mt-4">
            <div className="flex-1 bg-white/[0.14] rounded-[12px] px-3.5 py-[13px] text-[13px] font-mono truncate">
              {link}
            </div>
            <button
              type="button"
              onClick={copy}
              className={cn(
                "shrink-0 px-[18px] py-[13px] rounded-[12px] text-[13.5px] font-semibold",
                copied ? "bg-green-tint text-green-dark" : "bg-panel text-ink",
              )}
            >
              {copied ? "คัดลอกแล้ว ✓" : "คัดลอก"}
            </button>
          </div>
        </div>

        {/* Action row */}
        <div className="flex gap-2.5 mb-5">
          <button
            type="button"
            onClick={copy}
            className="flex-1 bg-card border border-line rounded-[14px] px-2.5 py-[15px] flex flex-col items-center gap-[7px]"
          >
            <Copy size={22} strokeWidth={1.8} className="text-green" />
            <span className="text-[12.5px] font-semibold">คัดลอกลิงก์</span>
          </button>
          <button
            type="button"
            className="flex-1 bg-card border border-line rounded-[14px] px-2.5 py-[15px] flex flex-col items-center gap-[7px]"
          >
            <Mail size={22} strokeWidth={1.8} className="text-green" />
            <span className="text-[12.5px] font-semibold">ส่งข้อความ</span>
          </button>
          <button
            type="button"
            className="flex-1 bg-card border border-line rounded-[14px] px-2.5 py-[15px] flex flex-col items-center gap-[7px]"
          >
            <QrCode size={22} strokeWidth={1.8} className="text-green" />
            <span className="text-[12.5px] font-semibold">QR โค้ด</span>
          </button>
        </div>

        {/* Members */}
        <div className="text-[13px] font-semibold text-secondary mx-0.5 mb-2.5">
          สมาชิกในทริป ({trip.members.length})
        </div>
        <div className="bg-card border border-line rounded-[16px] px-3.5 py-1.5">
          {trip.members.map((m, i) => (
            <MemberRow key={m.id} member={m} last={i === trip.members.length - 1} />
          ))}
        </div>
      </div>
    </div>
  );
}
