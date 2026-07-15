"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { BackHeader } from "@/components/ui/BackHeader";
import { CurChip } from "@/components/ui/primitives";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { ALL_CURRENCIES } from "@/lib/currency";
import { tripCurs } from "@/lib/split";
import type { CurrencyCode } from "@/lib/types";
import { useTripsStore } from "@/stores/tripsStore";

export default function TripSettingsPage() {
  const router = useRouter();
  const tripId = String(useParams().id);
  const trip = useTripsStore((s) => s.trips.find((t) => t.id === tripId));
  const addCurrency = useTripsStore((s) => s.addCurrency);
  const removeCurrency = useTripsStore((s) => s.removeCurrency);
  const deleteTrip = useTripsStore((s) => s.deleteTrip);

  const [expand, setExpand] = useState(false);
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    if (!trip) router.replace("/trips");
  }, [trip, router]);

  if (!trip) return null;

  const curs = tripCurs(trip);
  const canRemove = curs.length > 1;
  const addable = ALL_CURRENCIES.filter((c) => !curs.includes(c));

  const doDelete = () => {
    deleteTrip(trip.id);
    router.push("/trips");
  };

  return (
    <div className="animate-fade-in min-h-screen bg-panel pb-10">
      <BackHeader title="ตั้งค่าทริป" subtitle={trip.name} onBack={() => router.push(`/trips/${trip.id}`)} />

      <div className="px-4 dt:px-7 pt-1.5">
        <div className="text-[13px] font-semibold text-secondary mx-0.5 mt-1.5 mb-2.5">สกุลเงินที่ใช้ในทริป</div>
        <div className="bg-card border border-line rounded-[16px] p-4">
          <div className="flex flex-wrap gap-2">
            {curs.map((c) => {
              const primary = c === trip.currency;
              return (
                <div
                  key={c}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-full border-[1.5px] border-line bg-card text-[13.5px] font-semibold text-green-dark"
                >
                  {c}
                  {primary ? (
                    <span className="text-[9.5px] font-bold px-[5px] py-px rounded-full bg-green text-white">หลัก</span>
                  ) : null}
                  {canRemove ? (
                    <button
                      type="button"
                      onClick={() => removeCurrency(trip.id, c as CurrencyCode)}
                      aria-label={`ลบ ${c}`}
                      className="w-[18px] h-[18px] rounded-full bg-divider text-muted text-[13px] flex items-center justify-center leading-none"
                    >
                      ×
                    </button>
                  ) : null}
                </div>
              );
            })}
            {addable.length > 0 ? (
              <button
                type="button"
                onClick={() => setExpand((v) => !v)}
                className="flex items-center gap-[5px] px-[13px] py-2 rounded-full border-[1.5px] border-dashed border-edge bg-inset text-[13.5px] font-semibold text-secondary"
              >
                ＋ เพิ่ม
              </button>
            ) : null}
          </div>

          {expand ? (
            <div className="mt-3 pt-3 border-t border-divider-thin">
              <div className="text-[11.5px] text-muted mb-[7px]">เลือกสกุลเงินที่จะเพิ่ม</div>
              <div className="flex flex-wrap gap-1.5">
                {addable.map((c) => (
                  <CurChip
                    key={c}
                    label={c}
                    active={false}
                    onClick={() => {
                      addCurrency(trip.id, c);
                      setExpand(false);
                    }}
                  />
                ))}
              </div>
            </div>
          ) : null}

          <div className="text-[11.5px] text-muted mt-3 leading-[1.5]">
            สกุลหลักใช้คิดยอดรวม/ยอดหารของทริป · ลบเหลืออย่างน้อย 1 สกุล
          </div>
        </div>

        <button
          type="button"
          onClick={() => setConfirm(true)}
          className="w-full mt-4 bg-danger-tint text-danger rounded-[14px] p-[15px] text-[14.5px] font-semibold flex items-center justify-center gap-2"
        >
          <Trash2 size={18} strokeWidth={2} />
          ลบทริปนี้
        </button>
      </div>

      <BottomSheet open={confirm} onClose={() => setConfirm(false)}>
        <div className="text-[18px] font-bold">ลบทริปนี้?</div>
        <div className="text-[13.5px] text-secondary mt-1.5 leading-[1.5]">
          ค่าใช้จ่ายและยอดหารทั้งหมดในทริปนี้จะถูกลบถาวร กู้คืนไม่ได้
        </div>
        <div className="flex gap-2.5 mt-5">
          <button
            type="button"
            onClick={() => setConfirm(false)}
            className="flex-1 bg-card border border-line rounded-[14px] p-[15px] text-[15px] font-semibold text-secondary"
          >
            ยกเลิก
          </button>
          <button
            type="button"
            onClick={doDelete}
            className="flex-1 bg-danger text-white rounded-[14px] p-[15px] text-[15px] font-semibold"
          >
            ลบทริป
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}
