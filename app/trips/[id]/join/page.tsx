"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { uid } from "@/lib/id";
import { MEMBER_COLORS } from "@/lib/countries";
import { AUTH_LIVE } from "@/lib/auth/mode";
import { apiGet } from "@/lib/api/client";
import { Avatar } from "@/components/ui/primitives";
import type { Member } from "@/lib/types";
import { useTripsStore } from "@/stores/tripsStore";
import { useSessionStore } from "@/stores/sessionStore";

interface PreviewMemberDTO {
  id: string;
  name: string;
  initial: string;
  color: string;
  role: "owner" | "member";
  status: "joined" | "pending";
  isMe: boolean;
}
interface TripPreview {
  id: string;
  name: string;
  icon: string;
  members: Member[];
}

export default function TripJoinPage() {
  const router = useRouter();
  const tripId = String(useParams().id);
  const joinTrip = useTripsStore((s) => s.joinTrip);
  const claimTripMember = useTripsStore((s) => s.claimTripMember);
  const setJoinedAs = useSessionStore((s) => s.setJoinedAs);
  const joinedAs = useSessionStore((s) => s.joinedAs);
  const profile = useSessionStore((s) => s.profile);
  const profileReady = useSessionStore((s) => s.profileReady);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<TripPreview | null>(null);
  const [gone, setGone] = useState(false);

  // MOCK: onboard first. Live mode is handled by the AppShell session bridge
  // (authenticates + sets profileReady, or kicks to /login).
  useEffect(() => {
    if (profileReady || AUTH_LIVE) return;
    router.replace(`/onboarding?next=${encodeURIComponent(`/trips/${tripId}/join`)}`);
  }, [profileReady, tripId, router]);

  // Load the join preview (identity + members) directly — NOT via the trips
  // list, which only contains trips you already belong to. Gated on profileReady
  // so we only fetch once authenticated (live) / onboarded (mock).
  useEffect(() => {
    if (!profileReady) return;
    let cancelled = false;
    void (async () => {
      try {
        const dto = (await apiGet(`/trips/${tripId}/preview`)) as {
          id: string;
          name: string;
          icon: string | null;
          members: PreviewMemberDTO[];
        };
        if (cancelled) return;
        setPreview({
          id: dto.id,
          name: dto.name,
          icon: dto.icon ?? "🧳",
          members: dto.members.map((m) => ({
            id: m.id,
            name: m.name,
            initial: m.initial,
            color: m.color,
            role: m.role === "owner" ? "เจ้าของทริป" : "สมาชิก",
            status: m.status,
            isMe: m.isMe,
          })),
        });
      } catch {
        if (!cancelled) setGone(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [profileReady, tripId]);

  useEffect(() => {
    if (gone) router.replace("/trips");
  }, [gone, router]);

  // The creator, or a guest who already picked an identity on this browser →
  // straight to the trip (don't self-join twice). "Am I the creator?" uses the
  // reliable server `isMe` in live; mock has no real identity so it falls back
  // to a name match (mock testing uses distinct names).
  useEffect(() => {
    if (!preview) return;
    const owner = preview.members.find((m) => /เจ้าของ/.test(m.role ?? ""));
    const iAmOwner = AUTH_LIVE ? !!owner?.isMe : owner?.name === profile.name;
    if (joinedAs[tripId] || iAmOwner) router.replace(`/trips/${tripId}`);
  }, [preview, joinedAs, tripId, profile.name, router]);

  if (!profileReady || !preview) return null;

  const ownerMember = preview.members.find((m) => /เจ้าของ/.test(m.role ?? ""));
  const ownerId = ownerMember?.id;
  const joinedCount = preview.members.filter((m) => m.status === "joined").length;
  const claimable = preview.members.filter((m) => m.id !== ownerId);
  const alreadyListed = claimable.some((m) => m.name === profile.name);

  const pickExisting = async (memberId: string) => {
    if (busy) return;
    const target = claimable.find((m) => m.id === memberId);
    if (!target || target.status === "joined") return;
    setBusy(true);
    try {
      await claimTripMember(tripId, memberId);
      setJoinedAs(tripId, memberId);
      router.push(`/trips/${tripId}`);
    } catch {
      setBusy(false);
    }
  };

  const addSelf = async () => {
    if (busy) return;
    setBusy(true);
    const nm = profile.name.trim() || "เพื่อน";
    const color = MEMBER_COLORS[preview.members.length % MEMBER_COLORS.length];
    try {
      const newId = await joinTrip(tripId, {
        id: uid("m"),
        name: nm,
        initial: Array.from(nm)[0] ?? "?",
        color,
        role: "สมาชิก",
        status: "joined",
      });
      setJoinedAs(tripId, newId);
      router.push(`/trips/${tripId}`);
    } catch {
      setBusy(false);
    }
  };

  return (
    <div className="animate-fade-in min-h-screen bg-green text-panel flex flex-col">
      <div className="flex-1 flex flex-col justify-center px-6 dt:px-0 dt:max-w-[460px] dt:mx-auto w-full py-10">
        <div className="w-16 h-16 rounded-[20px] bg-white/[0.16] flex items-center justify-center text-[32px] mb-5">
          {preview.icon}
        </div>
        <div className="text-[15px] opacity-80">{ownerMember?.name ?? "เพื่อน"} ชวนคุณเข้าร่วมทริป</div>
        <div className="text-[28px] font-bold leading-tight mt-1">{preview.name}</div>

        <div className="flex items-center gap-2 mt-5">
          <div className="flex -space-x-2">
            {preview.members.slice(0, 5).map((m) => (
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
          onClick={() => router.push(`/trips/${tripId}`)}
          className="w-full mt-4 py-3 text-[13.5px] font-semibold opacity-80"
        >
          ยังไม่เข้าร่วมตอนนี้
        </button>
      </div>
    </div>
  );
}
