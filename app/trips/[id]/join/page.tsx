"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { uid } from "@/lib/id";
import { MEMBER_COLORS } from "@/lib/countries";
import { Avatar } from "@/components/ui/primitives";
import { useTripsStore } from "@/stores/tripsStore";
import { useSessionStore } from "@/stores/sessionStore";

export default function TripJoinPage() {
  const router = useRouter();
  const tripId = String(useParams().id);
  const trip = useTripsStore((s) => s.trips.find((t) => t.id === tripId));
  const hydrated = useTripsStore((s) => s.hydrated);
  const joinTrip = useTripsStore((s) => s.joinTrip);
  const claimTripMember = useTripsStore((s) => s.claimTripMember);
  const setJoinedAs = useSessionStore((s) => s.setJoinedAs);
  const joinedAs = useSessionStore((s) => s.joinedAs);
  const profile = useSessionStore((s) => s.profile);
  const profileReady = useSessionStore((s) => s.profileReady);
  const [busy, setBusy] = useState(false);

  // Fresh browser: set up a profile first, then come back here.
  useEffect(() => {
    if (!profileReady) router.replace(`/onboarding?next=/trips/${tripId}/join`);
  }, [profileReady, tripId, router]);

  useEffect(() => {
    if (hydrated && !trip) router.replace("/trips");
  }, [hydrated, trip, router]);

  // The creator never "joins" their own trip, and a guest who already picked an
  // identity on this browser is already in — send both straight to the trip.
  // Self-joining here would set joinedAs and mis-bucket the trip / drop owner
  // powers (the owner would resolve to a non-owner member).
  useEffect(() => {
    if (!trip) return;
    const owner = trip.members.find((m) => /เจ้าของ/.test(m.role ?? ""));
    if (joinedAs[trip.id] || (owner && owner.name === profile.name)) {
      router.replace(`/trips/${trip.id}`);
    }
  }, [trip, joinedAs, profile.name, router]);

  if (!profileReady || !trip) return null;

  const ownerMember = trip.members.find((m) => /เจ้าของ/.test(m.role ?? ""));
  const ownerId = ownerMember?.id;
  const joinedCount = trip.members.filter((m) => m.status === "joined").length;
  // The owner is the creator — never a claimable identity for a joining guest
  // (claiming it would hand over owner-only powers). Only non-owner members.
  const claimable = trip.members.filter((m) => m.id !== ownerId);
  const alreadyListed = claimable.some((m) => m.name === profile.name);

  // Pick a name the creator already added for you — mark it joined, act as them.
  // Guard: never claim the owner (not in `claimable`) or a name already taken by
  // another browser, which would put two people on one identity.
  const pickExisting = async (memberId: string) => {
    if (busy) return;
    const target = claimable.find((m) => m.id === memberId);
    if (!target || target.status === "joined") return;
    setBusy(true);
    try {
      await claimTripMember(trip.id, memberId);
      setJoinedAs(trip.id, memberId);
      router.push(`/trips/${trip.id}`);
    } catch {
      setBusy(false);
    }
  };

  // Or add yourself as a brand-new member using your profile name.
  const addSelf = async () => {
    if (busy) return;
    setBusy(true);
    const nm = profile.name.trim() || "เพื่อน";
    const color = MEMBER_COLORS[trip.members.length % MEMBER_COLORS.length];
    try {
      const newId = await joinTrip(trip.id, {
        id: uid("m"),
        name: nm,
        initial: Array.from(nm)[0] ?? "?",
        color,
        role: "สมาชิก",
        status: "joined",
      });
      setJoinedAs(trip.id, newId);
      router.push(`/trips/${trip.id}`);
    } catch {
      setBusy(false);
    }
  };

  return (
    <div className="animate-fade-in min-h-screen bg-green text-panel flex flex-col">
      <div className="flex-1 flex flex-col justify-center px-6 dt:px-0 dt:max-w-[460px] dt:mx-auto w-full py-10">
        <div className="w-16 h-16 rounded-[20px] bg-white/[0.16] flex items-center justify-center text-[32px] mb-5">
          {trip.icon}
        </div>
        <div className="text-[15px] opacity-80">{ownerMember?.name ?? "เพื่อน"} ชวนคุณเข้าร่วมทริป</div>
        <div className="text-[28px] font-bold leading-tight mt-1">{trip.name}</div>

        <div className="flex items-center gap-2 mt-5">
          <div className="flex -space-x-2">
            {trip.members.slice(0, 5).map((m) => (
              <div key={m.id} className="ring-2 ring-green rounded-full">
                <Avatar color={m.color} initial={m.initial} size={30} />
              </div>
            ))}
          </div>
          <div className="text-[12.5px] opacity-80">{joinedCount} คนอยู่ในทริปนี้</div>
        </div>

        <div className="text-[16px] font-bold mt-7">คุณคือใครในทริปนี้?</div>
        <div className="text-[12.5px] opacity-85 mt-1 leading-[1.5]">
          เลือกชื่อของคุณเพื่อเข้าไปเติมค่าใช้จ่าย — ถ้ายังไม่มีชื่อคุณ เพิ่มเองได้เลยด้านล่าง
        </div>

        <div className="mt-4 space-y-2">
          {claimable.map((m) => {
            const likely = m.name === profile.name;
            const taken = m.status === "joined";
            return (
              <button
                key={m.id}
                type="button"
                disabled={busy || taken}
                onClick={() => pickExisting(m.id)}
                className="w-full flex items-center gap-3 bg-panel text-ink rounded-[14px] px-3.5 py-3 text-left disabled:opacity-50"
              >
                <Avatar color={m.color} initial={m.initial} size={36} />
                <div className="flex-1 min-w-0">
                  <div className="text-[15px] font-semibold">{m.name}</div>
                  <div className="text-[11.5px] text-muted">
                    {taken ? "เข้าร่วมแล้ว" : likely ? "น่าจะเป็นคุณ — แตะเพื่อเข้าเลย" : "แตะถ้านี่คือคุณ"}
                  </div>
                </div>
              </button>
            );
          })}
          {claimable.length === 0 ? (
            <div className="text-[12.5px] opacity-80 bg-white/[0.1] rounded-[12px] px-3.5 py-3 leading-[1.5]">
              ยังไม่มีชื่อที่เจ้าของทริปเพิ่มไว้ — เพิ่มตัวเองด้านล่างได้เลย
            </div>
          ) : null}
        </div>

        {!alreadyListed ? (
          <button
            type="button"
            onClick={addSelf}
            disabled={busy}
            className="w-full mt-4 rounded-[14px] py-3.5 text-[14.5px] font-bold border-[1.5px] border-dashed border-white/50 disabled:opacity-60"
          >
            ＋ เพิ่มฉันเป็น “{profile.name}”
          </button>
        ) : null}

        <button
          type="button"
          onClick={() => router.push(`/trips/${trip.id}`)}
          className="w-full mt-4 py-3 text-[13.5px] font-semibold opacity-80"
        >
          ยังไม่เข้าร่วมตอนนี้
        </button>
      </div>
    </div>
  );
}
