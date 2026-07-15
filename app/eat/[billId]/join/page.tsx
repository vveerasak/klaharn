"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { uid } from "@/lib/id";
import { MEMBER_COLORS } from "@/lib/countries";
import { Avatar } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { useEatStore } from "@/stores/eatStore";
import { useSessionStore } from "@/stores/sessionStore";

export default function EatJoinPage() {
  const router = useRouter();
  const billId = String(useParams().billId);
  const bill = useEatStore((s) => s.eatBills.find((b) => b.id === billId));
  const eatHydrated = useEatStore((s) => s.eatHydrated);
  const addBillMember = useEatStore((s) => s.addBillMember);
  const setEatJoinedAs = useSessionStore((s) => s.setEatJoinedAs);
  const profile = useSessionStore((s) => s.profile);
  const profileReady = useSessionStore((s) => s.profileReady);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!profileReady) router.replace(`/onboarding?next=/eat/${billId}/join`);
  }, [profileReady, billId, router]);

  useEffect(() => {
    if (eatHydrated && !bill) router.replace("/eat");
  }, [eatHydrated, bill, router]);

  if (!profileReady || !bill) return null;

  const ownerId = bill.owner ?? bill.paidBy;
  const ownerMember = bill.members.find((m) => m.id === ownerId);

  // Pick an existing name the creator already added for you.
  const pickExisting = (memberId: string) => {
    setEatJoinedAs(bill.id, memberId);
    router.push(`/eat/${bill.id}`);
  };

  // Or add yourself as a brand-new member using your profile name.
  const addSelf = async () => {
    if (busy) return;
    setBusy(true);
    const nm = profile.name.trim() || "เพื่อน";
    const color = MEMBER_COLORS[bill.members.length % MEMBER_COLORS.length];
    try {
      const newId = await addBillMember(bill.id, {
        id: uid("p"),
        name: nm,
        initial: Array.from(nm)[0] ?? "?",
        color,
        status: "joined",
      });
      setEatJoinedAs(bill.id, newId);
      router.push(`/eat/${bill.id}`);
    } catch {
      setBusy(false);
    }
  };

  const alreadyListed = bill.members.some((m) => m.name === profile.name);

  return (
    <div className="animate-fade-in min-h-screen bg-terracotta text-on-accent flex flex-col">
      <div className="flex-1 flex flex-col justify-center px-6 dt:px-0 dt:max-w-[460px] dt:mx-auto w-full py-10">
        <div className="w-14 h-14 rounded-[18px] bg-white/[0.18] flex items-center justify-center text-[28px] mb-4">
          {bill.icon}
        </div>
        <div className="text-[14px] opacity-85">{ownerMember?.name ?? "เพื่อน"} ชวนคุณมาหารบิล</div>
        <div className="text-[26px] font-bold leading-tight mt-1">{bill.name}</div>

        <div className="text-[16px] font-bold mt-7">คุณคือใครในบิลนี้?</div>
        <div className="text-[12.5px] opacity-85 mt-1 leading-[1.5]">
          เลือกชื่อของคุณเพื่อดูว่าต้องจ่ายเท่าไหร่ — ถ้ายังไม่มีชื่อคุณ เพิ่มเองได้เลยด้านล่าง
        </div>

        <div className="mt-4 space-y-2">
          {bill.members.map((m) => {
            const isOwner = m.id === ownerId;
            const likely = m.name === profile.name;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => pickExisting(m.id)}
                className="w-full flex items-center gap-3 bg-panel text-ink rounded-[14px] px-3.5 py-3 text-left"
              >
                <Avatar color={m.color} initial={m.initial} size={36} />
                <div className="flex-1 min-w-0">
                  <div className="text-[15px] font-semibold">{m.name}</div>
                  <div className="text-[11.5px] text-muted">
                    {isOwner ? "เจ้าของบิล" : likely ? "น่าจะเป็นคุณ — แตะเพื่อเข้าเลย" : "แตะถ้านี่คือคุณ"}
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

        <div className="text-[11.5px] opacity-75 mt-3 leading-[1.5]">
          เพิ่มแล้วคุณจะเข้าไปในนามนี้ แล้วเลือกเมนูที่คุณกินได้เลย
        </div>

        <button
          type="button"
          onClick={() => router.push(`/eat/${bill.id}`)}
          className="w-full mt-4 py-3 text-[13.5px] font-semibold opacity-80"
        >
          ยังไม่เข้าร่วมตอนนี้
        </button>
      </div>
    </div>
  );
}
