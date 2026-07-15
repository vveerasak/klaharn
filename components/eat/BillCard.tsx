"use client";

import type { Bill } from "@/lib/types";
import { billTotal } from "@/lib/split";
import { fmt } from "@/lib/currency";
import { AvatarStack, StatusPill } from "@/components/ui/primitives";

export function BillCard({
  bill,
  actor,
  onOpen,
}: {
  bill: Bill;
  /** The acting viewer (owner or invited guest). Defaults to the owner view. */
  actor?: string;
  onOpen: () => void;
}) {
  const total = billTotal(bill.items);
  const payer = bill.members.find((m) => m.id === bill.paidBy);
  const ownerId = bill.owner ?? bill.paidBy;
  const ownerMember = bill.members.find((m) => m.id === ownerId);
  const claimers = new Set<string>();
  bill.items.forEach((it) => it.claimedBy.forEach((id) => claimers.add(id)));
  const done = claimers.size;
  const all = bill.members.length;
  const complete = done >= all;

  const isInvitee = !!actor && actor !== ownerId;
  const mine = !actor || actor === ownerId;
  const meClaimed = !!actor && bill.items.some((it) => it.claimedBy.includes(actor));

  const pill = isInvitee
    ? { tone: meClaimed ? ("joined" as const) : ("pending" as const), label: meClaimed ? "คุณเลือกแล้ว" : "ยังไม่ได้เลือกเมนู" }
    : { tone: complete ? ("joined" as const) : ("pending" as const), label: complete ? "เลือกครบแล้ว" : `${done}/${all} คนเลือกแล้ว` };

  return (
    <button
      type="button"
      onClick={onOpen}
      className="w-full text-left block bg-card border border-line rounded-[18px] p-4 mb-3 dt:mb-0 animate-slide-up"
    >
      <div className="flex items-center gap-[13px]">
        <div className="w-[46px] h-[46px] rounded-[14px] bg-eat-tile flex items-center justify-center text-[23px] shrink-0">
          {bill.icon}
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[16px] font-semibold truncate">{bill.name}</div>
          <div className="text-[12.5px] text-muted mt-0.5">
            {mine ? "บิลของคุณ" : `โดย ${ownerMember?.name ?? "?"}`} · {all} คน · {payer?.name} จ่าย
          </div>
        </div>
        <div className="text-right shrink-0">
          <div className="text-[16px] font-bold">{fmt(total, bill.currency)}</div>
          <div className="text-[11px] text-muted">ยอดบิล</div>
        </div>
      </div>
      <div className="flex items-center justify-between mt-[13px] pt-[13px] border-t border-divider">
        <AvatarStack members={bill.members.slice(0, 4)} />
        <StatusPill tone={pill.tone}>{pill.label}</StatusPill>
      </div>
    </button>
  );
}
