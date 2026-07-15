"use client";

import { useRouter } from "next/navigation";
import { Eyebrow, SectionLabel } from "@/components/ui/primitives";
import { Fab } from "@/components/ui/Fab";
import { TripCard } from "@/components/trips/TripCard";
import { balances, effMe } from "@/lib/split";
import { fmt, toBase } from "@/lib/currency";
import { useTripsStore } from "@/stores/tripsStore";
import { useSessionStore } from "@/stores/sessionStore";

export default function DashboardPage() {
  const router = useRouter();
  const trips = useTripsStore((s) => s.trips);
  const profile = useSessionStore((s) => s.profile);
  const joinedAs = useSessionStore((s) => s.joinedAs);

  // A trip this browser joined as a guest, but whose member the owner has since
  // removed, disappears — the stale joinedAs no longer resolves to a member.
  const visible = trips.filter(
    (t) => !joinedAs[t.id] || t.members.some((m) => m.id === joinedAs[t.id]),
  );

  const owed = visible.reduce((sum, t) => {
    const net = Math.round(balances(t)[effMe(t, joinedAs)] ?? 0);
    return sum + toBase(Math.max(0, net), t.currency, profile.currency);
  }, 0);

  // Split by whether THIS browser joined the trip as a guest (per-browser).
  const owned = visible.filter((t) => !joinedAs[t.id]);
  const invited = visible.filter((t) => joinedAs[t.id]);

  return (
    <div className="animate-fade-in-fast pb-[150px]">
      <header className="bg-green text-panel pt-[56px] px-[22px] pb-[18px] dt:pt-9 dt:px-[34px] dt:pb-[22px]">
        <div className="flex items-center justify-between">
          <div>
            <Eyebrow className="opacity-70">Trips · ทริป</Eyebrow>
            <div className="text-[26px] font-bold mt-1">ทริปของคุณ</div>
          </div>
          <button
            type="button"
            aria-label="โปรไฟล์"
            onClick={() => router.push("/profile")}
            className="w-11 h-11 rounded-full bg-white/[0.16] flex items-center justify-center font-bold text-[15px]"
          >
            {profile.name}
          </button>
        </div>
        <div className="flex gap-5 mt-5">
          <div>
            <div className="text-[22px] font-bold">{visible.length}</div>
            <div className="text-[12px] opacity-[0.72]">ทริปทั้งหมด</div>
          </div>
          <div className="w-px bg-white/20" />
          <div>
            <div className="text-[22px] font-bold">{fmt(owed, profile.currency)}</div>
            <div className="text-[12px] opacity-[0.72]">คุณต้องได้คืน</div>
          </div>
        </div>
      </header>

      <div className="px-4 dt:px-7 pt-[18px]">
        <SectionLabel className="mx-0.5 mb-3">ทริปของคุณ</SectionLabel>
        {owned.length ? (
          <div className="dt:grid dt:grid-cols-2 dt:gap-[14px] dt:items-start">
            {owned.map((t) => (
              <TripCard key={t.id} trip={t} onOpen={() => router.push(`/trips/${t.id}`)} />
            ))}
          </div>
        ) : (
          <div className="text-center py-8 px-5 bg-card border border-line rounded-[16px] text-muted mb-2">
            <div className="text-[14px] font-semibold text-secondary">ยังไม่มีทริปที่คุณสร้าง</div>
            <div className="text-[12.5px] mt-1">กดปุ่มด้านล่างเพื่อสร้างทริปแรก</div>
          </div>
        )}

        {invited.length ? (
          <>
            <SectionLabel className="mx-0.5 mb-3 mt-7">ทริปที่เพื่อนชวน</SectionLabel>
            <div className="dt:grid dt:grid-cols-2 dt:gap-[14px] dt:items-start">
              {invited.map((t) => (
                <TripCard key={t.id} trip={t} onOpen={() => router.push(`/trips/${t.id}`)} />
              ))}
            </div>
          </>
        ) : null}
      </div>

      <Fab label="สร้างทริปใหม่" variant="dark" onClick={() => router.push("/trips/new")} />
    </div>
  );
}
