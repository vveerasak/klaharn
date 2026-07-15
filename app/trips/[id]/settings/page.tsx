"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { BackHeader } from "@/components/ui/BackHeader";
import { Avatar, CurChip } from "@/components/ui/primitives";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { ALL_CURRENCIES } from "@/lib/currency";
import { MEMBER_COLORS } from "@/lib/countries";
import { uid } from "@/lib/id";
import { amOwner, effMe, tripCurs } from "@/lib/split";
import type { CurrencyCode } from "@/lib/types";
import { useTripsStore } from "@/stores/tripsStore";
import { useSessionStore } from "@/stores/sessionStore";

export default function TripSettingsPage() {
  const router = useRouter();
  const tripId = String(useParams().id);
  const trip = useTripsStore((s) => s.trips.find((t) => t.id === tripId));
  const addCurrency = useTripsStore((s) => s.addCurrency);
  const removeCurrency = useTripsStore((s) => s.removeCurrency);
  const deleteTrip = useTripsStore((s) => s.deleteTrip);
  const addTripMember = useTripsStore((s) => s.addTripMember);
  const removeTripMember = useTripsStore((s) => s.removeTripMember);
  const joinedAs = useSessionStore((s) => s.joinedAs);
  const hydrated = useTripsStore((s) => s.hydrated);

  const [expand, setExpand] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [newName, setNewName] = useState("");
  const [memberBusy, setMemberBusy] = useState(false);
  const [memberErr, setMemberErr] = useState<string | null>(null);

  useEffect(() => {
    if (hydrated && !trip) router.replace("/trips");
  }, [hydrated, trip, router]);

  if (!trip) return null;

  const owner = amOwner(trip, joinedAs);
  const meId = effMe(trip, joinedAs);
  const curs = tripCurs(trip);
  const canRemove = curs.length > 1;
  const addable = ALL_CURRENCIES.filter((c) => !curs.includes(c));

  const addMember = async () => {
    const nm = newName.trim();
    if (!nm || memberBusy) return;
    setMemberErr(null);
    setMemberBusy(true);
    const color = MEMBER_COLORS[trip.members.length % MEMBER_COLORS.length];
    try {
      await addTripMember(trip.id, {
        id: uid("m"),
        name: nm,
        initial: Array.from(nm)[0] ?? "?",
        color,
        status: "pending",
      });
      setNewName("");
    } catch {
      setMemberErr("เพิ่มสมาชิกไม่สำเร็จ ลองอีกครั้ง");
    } finally {
      setMemberBusy(false);
    }
  };

  const removeMember = async (memberId: string) => {
    if (memberBusy) return;
    setMemberErr(null);
    setMemberBusy(true);
    try {
      await removeTripMember(trip.id, memberId);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      setMemberErr(
        msg === "PAYER_IN_USE"
          ? "ลบไม่ได้ — สมาชิกนี้เป็นคนสำรองจ่ายในบางรายการ ลบหรือย้ายรายการนั้นก่อน"
          : "ลบสมาชิกไม่สำเร็จ ลองอีกครั้ง",
      );
    } finally {
      setMemberBusy(false);
    }
  };

  const doDelete = () => {
    deleteTrip(trip.id);
    router.push("/trips");
  };

  return (
    <div className="animate-fade-in min-h-screen bg-panel pb-10">
      <BackHeader title="ตั้งค่าทริป" subtitle={trip.name} onBack={() => router.push(`/trips/${trip.id}`)} />

      <div className="px-4 dt:px-7 pt-1.5">
        <div className="text-[13px] font-semibold text-secondary mx-0.5 mt-1.5 mb-2.5">สมาชิกในทริป</div>
        <div className="bg-card border border-line rounded-[16px] p-4 mb-5">
          <div className="space-y-1">
            {trip.members.map((m) => {
              const isOwnerMember = /เจ้าของ/.test(m.role ?? "");
              return (
                <div key={m.id} className="flex items-center gap-3 py-2">
                  <Avatar color={m.color} initial={m.initial} size={38} />
                  <div className="flex-1 min-w-0">
                    <div className="text-[14.5px] font-semibold flex items-center gap-1.5">
                      {m.name}
                      {m.id === meId ? (
                        <span className="text-[10px] font-bold px-1.5 py-px rounded-full bg-green text-white">คุณ</span>
                      ) : null}
                    </div>
                    <div className="text-[11.5px] text-muted">
                      {isOwnerMember ? "เจ้าของทริป" : m.status === "joined" ? "เข้าร่วมแล้ว" : "ยังไม่เข้าร่วม"}
                    </div>
                  </div>
                  {owner && !isOwnerMember ? (
                    <button
                      type="button"
                      onClick={() => removeMember(m.id)}
                      disabled={memberBusy}
                      aria-label={`ลบ ${m.name}`}
                      className="shrink-0 w-8 h-8 rounded-full bg-danger-tint text-danger flex items-center justify-center disabled:opacity-50"
                    >
                      <Trash2 size={15} strokeWidth={2} />
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>

          {owner ? (
            <div className="mt-3 pt-3 border-t border-divider-thin">
              <div className="flex gap-2">
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") addMember();
                  }}
                  placeholder="เพิ่มชื่อเพื่อน"
                  className="flex-1 text-[14px] border border-line rounded-[11px] px-3.5 py-[11px] bg-inset"
                />
                <button
                  type="button"
                  onClick={addMember}
                  disabled={memberBusy || !newName.trim()}
                  className="shrink-0 bg-green-tint text-green-dark rounded-[11px] px-[18px] text-[14px] font-semibold disabled:opacity-50"
                >
                  เพิ่ม
                </button>
              </div>
              <div className="text-[11.5px] text-muted mt-2.5 leading-[1.5]">
                เพิ่มชื่อไว้ให้เพื่อนเลือกตอน join · ลบสมาชิกที่ยังไม่จ่ายได้ · คนที่ถูกลบจะไม่เห็นทริปนี้อีก
              </div>
            </div>
          ) : (
            <div className="text-[11.5px] text-muted mt-3 pt-3 border-t border-divider-thin leading-[1.5]">
              เฉพาะเจ้าของทริปเท่านั้นที่เพิ่ม/ลบสมาชิกได้
            </div>
          )}

          {memberErr ? (
            <div className="mt-3 bg-danger-tint text-danger rounded-[11px] px-3.5 py-2.5 text-[12.5px] font-medium leading-[1.5]">
              {memberErr}
            </div>
          ) : null}
        </div>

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

        {owner ? (
          <button
            type="button"
            onClick={() => setConfirm(true)}
            className="w-full mt-4 bg-danger-tint text-danger rounded-[14px] p-[15px] text-[14.5px] font-semibold flex items-center justify-center gap-2"
          >
            <Trash2 size={18} strokeWidth={2} />
            ลบทริปนี้
          </button>
        ) : (
          <div className="mt-4 bg-inset border border-line rounded-[14px] p-[15px] text-[12.5px] text-muted text-center">
            เฉพาะเจ้าของทริปเท่านั้นที่ลบทริปได้
          </div>
        )}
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
