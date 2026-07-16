"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { uid } from "@/lib/id";
import { MEMBER_COLORS } from "@/lib/countries";
import { AUTH_LIVE } from "@/lib/auth/mode";
import { apiGet } from "@/lib/api/client";
import { Avatar } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import type { Member } from "@/lib/types";
import { useEatStore } from "@/stores/eatStore";
import { useSessionStore } from "@/stores/sessionStore";

interface PreviewMemberDTO {
  id: string;
  name: string;
  initial: string;
  color: string;
  status: "joined" | "pending";
  isMe: boolean;
}
interface BillPreview {
  id: string;
  name: string;
  icon: string;
  paidByMemberId: string | null;
  members: Member[];
}

export default function EatJoinPage() {
  const router = useRouter();
  const billId = String(useParams().billId);
  const addBillMember = useEatStore((s) => s.addBillMember);
  const claimBillMember = useEatStore((s) => s.claimBillMember);
  const setEatJoinedAs = useSessionStore((s) => s.setEatJoinedAs);
  const eatJoinedAs = useSessionStore((s) => s.eatJoinedAs);
  const profile = useSessionStore((s) => s.profile);
  const profileReady = useSessionStore((s) => s.profileReady);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<BillPreview | null>(null);
  const [gone, setGone] = useState(false);

  // MOCK: onboard first. Live is handled by the AppShell session bridge.
  useEffect(() => {
    if (profileReady || AUTH_LIVE) return;
    router.replace(`/onboarding?next=${encodeURIComponent(`/eat/${billId}/join`)}`);
  }, [profileReady, billId, router]);

  // Load the join preview directly (the bills list only has bills you belong to).
  useEffect(() => {
    if (!profileReady) return;
    let cancelled = false;
    void (async () => {
      try {
        const dto = (await apiGet(`/bills/${billId}/preview`)) as {
          id: string;
          name: string;
          icon: string | null;
          paidByMemberId: string | null;
          members: PreviewMemberDTO[];
        };
        if (cancelled) return;
        setPreview({
          id: dto.id,
          name: dto.name,
          icon: dto.icon ?? "🍽️",
          paidByMemberId: dto.paidByMemberId,
          members: dto.members.map((m) => ({
            id: m.id,
            name: m.name,
            initial: m.initial,
            color: m.color,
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
  }, [profileReady, billId]);

  useEffect(() => {
    if (gone) router.replace("/eat");
  }, [gone, router]);

  // Already picked an identity on this browser → straight to the bill.
  useEffect(() => {
    if (preview && eatJoinedAs[billId]) router.replace(`/eat/${billId}`);
  }, [preview, eatJoinedAs, billId, router]);

  if (!profileReady || !preview) return null;

  const ownerMember = preview.members.find((m) => m.id === preview.paidByMemberId);
  const alreadyListed = preview.members.some((m) => m.name === profile.name);

  const pickExisting = async (memberId: string) => {
    if (busy) return;
    const target = preview.members.find((m) => m.id === memberId);
    if (!target || target.status === "joined") return;
    setBusy(true);
    try {
      await claimBillMember(billId, memberId);
      setEatJoinedAs(billId, memberId);
      router.push(`/eat/${billId}`);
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
      const newId = await addBillMember(billId, {
        id: uid("p"),
        name: nm,
        initial: Array.from(nm)[0] ?? "?",
        color,
        status: "joined",
      });
      setEatJoinedAs(billId, newId);
      router.push(`/eat/${billId}`);
    } catch {
      setBusy(false);
    }
  };

  return (
    <div className="animate-fade-in min-h-screen bg-terracotta text-on-accent flex flex-col">
      <div className="flex-1 flex flex-col justify-center px-6 dt:px-0 dt:max-w-[460px] dt:mx-auto w-full py-10">
        <div className="w-14 h-14 rounded-[18px] bg-white/[0.18] flex items-center justify-center text-[28px] mb-4">
          {preview.icon}
        </div>
        <div className="text-[14px] opacity-85">{ownerMember?.name ?? "เพื่อน"} ชวนคุณมาหารบิล</div>
        <div className="text-[26px] font-bold leading-tight mt-1">{preview.name}</div>

        <div className="text-[16px] font-bold mt-7">คุณคือใครในบิลนี้?</div>
        <div className="text-[12.5px] opacity-85 mt-1 leading-[1.5]">
          เลือกชื่อของคุณเพื่อดูว่าต้องจ่ายเท่าไหร่ — ถ้ายังไม่มีชื่อคุณ เพิ่มเองได้เลยด้านล่าง
        </div>

        <div className="mt-4 space-y-2">
          {preview.members.map((m) => {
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
        </div>

        {!alreadyListed ? (
          <button
            type="button"
            onClick={addSelf}
            disabled={busy}
            className={cn(
              "w-full mt-4 rounded-[14px] py-3.5 text-[14.5px] font-bold border-[1.5px] border-dashed border-white/50 disabled:opacity-60",
            )}
          >
            ＋ เพิ่มฉันเป็น “{profile.name}”
          </button>
        ) : null}

        <button
          type="button"
          onClick={() => router.push(`/eat/${billId}`)}
          className="w-full mt-4 py-3 text-[13.5px] font-semibold opacity-80"
        >
          ยังไม่เข้าร่วมตอนนี้
        </button>
      </div>
    </div>
  );
}
