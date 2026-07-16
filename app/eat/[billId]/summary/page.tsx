"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { BackHeader } from "@/components/ui/BackHeader";
import { Avatar } from "@/components/ui/primitives";
import { Breakdown } from "@/components/split/Breakdown";
import { cn } from "@/lib/cn";
import { fmt } from "@/lib/currency";
import { receiptCompute } from "@/lib/split";
import { useCopy } from "@/lib/useCopy";
import { useReceiptAdjustments } from "@/lib/useReceiptAdjustments";
import { useEatStore } from "@/stores/eatStore";

export default function EatSummaryPage() {
  const router = useRouter();
  const billId = String(useParams().billId);
  const bill = useEatStore((s) => s.eatBills.find((b) => b.id === billId));
  const setAdjustments = useEatStore((s) => s.setAdjustments);
  const eatHydrated = useEatStore((s) => s.eatHydrated);
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const shareLink = `${origin}/eat/${billId}/join`;
  const { copied, copy } = useCopy(shareLink);
  const { receipt: adjusted, onAdjust } = useReceiptAdjustments(
    bill,
    bill ? (patch) => setAdjustments(bill.id, patch) : undefined,
  );

  useEffect(() => {
    if (eatHydrated && !bill) router.replace("/eat");
  }, [eatHydrated, bill, router]);

  if (!bill) return null;

  const r = adjusted ?? bill;
  const pool = bill.members.map((m) => m.id);
  const rc = receiptCompute(r, pool);
  const payer = bill.members.find((m) => m.id === bill.paidBy);
  const others = bill.members.filter((m) => m.id !== bill.paidBy);
  const collect = others.reduce((s, m) => s + (rc.perNet[m.id] ?? 0), 0);

  return (
    <div className="animate-fade-in min-h-screen bg-panel pb-10">
      <BackHeader title="สรุปบิล" onBack={() => router.push(`/eat/${billId}`)} />

      <div className="px-4 dt:px-7 pt-1.5">
        {/* Green summary card */}
        <div className="bg-green text-panel rounded-[20px] p-5 mb-4">
          <div className="text-[14px] opacity-85">{bill.name}</div>
          <div className="text-[30px] font-bold mt-1">{fmt(rc.net, bill.currency)}</div>
          <div className="flex items-center gap-[9px] mt-3.5 pt-3.5 border-t border-white/[0.18]">
            <Avatar color={payer?.color ?? "#4c6138"} initial={payer?.initial ?? ""} size={36} />
            <div className="flex-1">
              <div className="text-[14px] font-semibold">{payer?.name} สำรองจ่ายไปก่อน</div>
              <div className="text-[12px] opacity-80">รอรับคืนจากเพื่อน</div>
            </div>
            <div className="text-[16px] font-bold">+{fmt(collect, bill.currency)}</div>
          </div>
        </div>

        {/* Breakdown (eat labels) */}
        <div className="mb-[18px]">
          <Breakdown
            rc={rc}
            receipt={r}
            currency={bill.currency}
            onAdjust={onAdjust}
            labels={{ food: "ค่าอาหาร", alc: "🍺 แอลกอฮอล์", discount: "ส่วนลดค่าอาหาร" }}
          />
        </div>

        {/* Per-person */}
        <div className="text-[13px] font-semibold text-secondary mx-0.5 mb-2.5">
          แต่ละคนต้องจ่ายให้ {payer?.name}
        </div>
        <div className="bg-card border border-line rounded-[16px] px-3.5 py-1.5 mb-[18px]">
          {others.map((m, i) => {
            const claimed = bill.items.filter((it) => it.claimedBy.includes(m.id)).length;
            return (
              <div
                key={m.id}
                className={cn(
                  "flex items-center gap-3 py-[13px]",
                  i < others.length - 1 && "border-b border-divider-thin",
                )}
              >
                <Avatar color={m.color} initial={m.initial} size={38} />
                <div className="flex-1">
                  <div className="text-[14.5px] font-semibold">{m.name}</div>
                  <div className={cn("text-[12px]", m.status === "joined" ? "text-muted" : "text-terracotta")}>
                    {m.status === "joined" ? `${claimed} เมนู` : "ยังไม่ได้เลือกเมนู"}
                  </div>
                </div>
                <div className="text-[15.5px] font-bold text-terracotta">
                  {fmt(rc.perNet[m.id] ?? 0, bill.currency)}
                </div>
              </div>
            );
          })}
        </div>

        {/* Share link */}
        <div className="flex gap-2">
          <div className="flex-1 bg-card border border-line rounded-[12px] px-3.5 py-[13px] text-[13px] font-mono text-secondary truncate flex items-center">
            {shareLink}
          </div>
          <button
            type="button"
            onClick={copy}
            className={cn(
              "shrink-0 px-[18px] py-[13px] rounded-[12px] text-[13.5px] font-semibold",
              copied ? "bg-green-tint text-green-dark" : "bg-ink text-panel",
            )}
          >
            {copied ? "คัดลอกแล้ว ✓" : "คัดลอก"}
          </button>
        </div>
        <div className="text-[12px] text-muted mt-2.5 text-center">
          ส่งลิงก์นี้ให้เพื่อนที่ยังไม่ได้เลือกเมนู
        </div>
      </div>
    </div>
  );
}
