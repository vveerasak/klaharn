"use client";

import { useState } from "react";
import { Check, ChevronLeft } from "lucide-react";
import type { CurrencyCode, Item, Member, Receipt } from "@/lib/types";
import { receiptCompute } from "@/lib/split";
import { useReceiptAdjustments } from "@/lib/useReceiptAdjustments";
import { fmt } from "@/lib/currency";
import { cn } from "@/lib/cn";
import { useCopy } from "@/lib/useCopy";
import { AvatarStack, Chip } from "@/components/ui/primitives";
import { Breakdown, type Adjustments } from "./Breakdown";

interface EqualData {
  rows: { member: Member; amount: number }[];
  perHead: number;
  currency: CurrencyCode;
  count: number;
}

export function SplitView({
  title,
  meta,
  members,
  currency,
  isItems,
  receipt,
  items,
  showBreakdown,
  isEat,
  itemNoun,
  takeVerb,
  alcLabel,
  equal,
  onToggleClaim,
  onAdjust,
  onBack,
  onSummary,
  onEdit,
  onAddSelfItem,
  initialMeId,
  shareLink,
}: {
  title: string;
  meta: string;
  members: Member[];
  currency: CurrencyCode;
  isItems: boolean;
  receipt?: Receipt;
  items: Item[];
  showBreakdown: boolean;
  isEat: boolean;
  itemNoun: string;
  takeVerb: string;
  alcLabel: string;
  equal?: EqualData;
  onToggleClaim?: (itemId: string, memberId: string) => void;
  onAdjust?: (patch: Adjustments) => void;
  onBack: () => void;
  onSummary?: () => void;
  onEdit?: () => void;
  onAddSelfItem?: (draft: { name: string; price: number; alcohol: boolean }, meId: string) => void;
  /** Pre-selected acting member (e.g. a joined guest's own identity). */
  initialMeId?: string;
  /** When set, shows a "ชวนเพื่อน" button in the header that copies this link. */
  shareLink?: string;
}) {
  const { copied, copy } = useCopy(shareLink ?? "");
  const [meId, setMeId] = useState(initialMeId ?? members[0]?.id ?? "");
  const [assignMode, setAssignMode] = useState(false);
  const [adding, setAdding] = useState(false);
  const [aName, setAName] = useState("");
  const [aPrice, setAPrice] = useState("");
  const [aAlc, setAAlc] = useState(false);
  // Local, debounced receipt edits — typing a discount/service/VAT digit updates
  // the breakdown instantly and only hits the API once the user pauses.
  const { receipt: adjReceipt, onAdjust: onAdjustDebounced } = useReceiptAdjustments(receipt, onAdjust);

  const submitSelfItem = () => {
    const price = parseFloat(aPrice) || 0;
    if (!aName.trim() || price <= 0) return;
    onAddSelfItem?.({ name: aName.trim(), price, alcohol: aAlc }, meId);
    setAName("");
    setAPrice("");
    setAAlc(false);
    setAdding(false);
  };
  const me = members.find((m) => m.id === meId) ?? members[0];

  const pool = members.map((m) => m.id);
  const rc = adjReceipt ? receiptCompute(adjReceipt, pool) : null;

  let unassigned = 0;
  let assignedGross = 0;
  let assignedCount = 0;
  items.forEach((it) => {
    const claimed = it.claimedBy.length > 0;
    const price = Number(it.price) || 0;
    if (!claimed) unassigned += price;
    else {
      assignedGross += price;
      assignedCount += 1;
    }
  });

  const footLabel = assignMode
    ? `แบ่งแล้ว ${assignedCount}/${items.length} รายการ`
    : isItems
      ? `ยอดของ ${me?.name ?? ""}`
      : `หารกัน ${equal?.count ?? 0} คน`;
  const footAmount = assignMode
    ? fmt(assignedGross, currency)
    : isItems
      ? fmt(rc?.perNet[meId] ?? 0, currency)
      : fmt(equal?.perHead ?? 0, equal?.currency ?? currency);
  const hasUnassigned = isItems && unassigned > 0.5;

  const summaryButton =
    isEat && onSummary ? (
      <button
        type="button"
        onClick={onSummary}
        className="w-full mt-2 bg-ink text-panel rounded-[14px] py-3.5 text-[15px] font-semibold"
      >
        ดูสรุปว่าใครจ่ายเท่าไหร่
      </button>
    ) : null;

  return (
    <div className="animate-fade-in min-h-screen bg-panel pb-[160px] dt:pb-10">
      {/* Dark header */}
      <div className="pt-[50px] px-4 pb-4 bg-ink text-panel dt:px-7 dt:pt-8">
        <div className="flex items-center justify-between">
          <button
            type="button"
            aria-label="ย้อนกลับ"
            onClick={onBack}
            className="w-10 h-10 rounded-full bg-white/[0.14] flex items-center justify-center text-panel"
          >
            <ChevronLeft size={20} strokeWidth={2.2} />
          </button>
          <div className="flex gap-2">
            {shareLink ? (
              <button
                type="button"
                onClick={copy}
                className="px-3.5 py-2 rounded-full bg-white/[0.14] text-[13px] font-semibold text-panel"
              >
                {copied ? "คัดลอกลิงก์แล้ว ✓" : "ชวนเพื่อน"}
              </button>
            ) : null}
            {onEdit ? (
              <button
                type="button"
                onClick={onEdit}
                className="px-3.5 py-2 rounded-full bg-white/[0.14] text-[13px] font-semibold text-panel"
              >
                แก้ไข
              </button>
            ) : null}
          </div>
        </div>
        <div className="mt-3.5 text-[22px] font-bold">{title}</div>
        <div className="text-[13px] opacity-70 mt-[3px]">{meta}</div>
      </div>

      {/* Desktop: 2-col (left = selection, right = sticky summary + breakdown) */}
      <div className="dt:grid dt:grid-cols-[1.4fr_1fr] dt:gap-5 dt:items-start dt:px-7">
        {/* LEFT */}
        <div>
          {isItems ? (
            <div>
              {/* mode segment */}
              <div className="pt-4 px-4 dt:px-0">
                <div className="flex gap-1.5 bg-track rounded-[12px] p-1">
                  <button
                    type="button"
                    onClick={() => setAssignMode(false)}
                    className={cn(
                      "flex-1 rounded-[10px] py-[9px] text-[13px] font-semibold",
                      !assignMode ? "bg-ink text-panel" : "bg-card text-secondary",
                    )}
                  >
                    ฉันเลือกเอง
                  </button>
                  <button
                    type="button"
                    onClick={() => setAssignMode(true)}
                    className={cn(
                      "flex-1 rounded-[10px] py-[9px] text-[13px] font-semibold",
                      assignMode ? "bg-ink text-panel" : "bg-card text-secondary",
                    )}
                  >
                    เจ้าของจัดให้
                  </button>
                </div>
              </div>

              {!assignMode ? (
                <div className="pt-3.5 px-4 pb-1.5 dt:px-0">
                  <div className="text-[13px] font-semibold text-secondary mb-[9px]">เลือกดูในนามของ</div>
                  <div className="flex flex-wrap gap-[7px]">
                    {members.map((m) => (
                      <Chip
                        key={m.id}
                        active={m.id === meId}
                        onClick={() => setMeId(m.id)}
                        dot={{ color: m.color, initial: m.initial }}
                      >
                        {m.name}
                      </Chip>
                    ))}
                  </div>
                  <div className="text-[12.5px] text-muted mt-2.5">
                    แตะ{itemNoun}ที่ <b className="text-green">{me?.name}</b> {takeVerb} — ราคาจะถูกหารเฉพาะคนที่เลือก
                  </div>
                </div>
              ) : (
                <div className="pt-3.5 px-4 pb-0.5 dt:px-0">
                  <div className="text-[12.5px] text-muted">
                    เลือกได้เลยว่าแต่ละ{itemNoun}ใครหารบ้าง — แตะชื่อคนใต้{itemNoun}เพื่อเพิ่ม/เอาออก
                  </div>
                </div>
              )}

              {/* item rows */}
              <div className="pt-2 px-4 dt:px-0">
                {items.map((it) => {
                  const claimed = it.claimedBy.length > 0;
                  const price = Number(it.price) || 0;
                  const per = claimed ? price / it.claimedBy.length : 0;
                  const mine = it.claimedBy.includes(meId);
                  const claimers = it.claimedBy
                    .map((id) => members.find((m) => m.id === id))
                    .filter((m): m is Member => !!m);

                  if (!assignMode) {
                    return (
                      <button
                        key={it.id}
                        type="button"
                        onClick={() => onToggleClaim?.(it.id, meId)}
                        className={cn(
                          "w-full flex items-center gap-[13px] rounded-[15px] p-3.5 mb-[9px] border-[1.5px] transition-[background,border] duration-[120ms]",
                          mine ? "bg-green-tint border-green" : "bg-card border-line",
                        )}
                      >
                        <div
                          className={cn(
                            "w-[26px] h-[26px] rounded-[8px] shrink-0 flex items-center justify-center border-[1.5px]",
                            mine ? "bg-green border-green" : "bg-panel border-edge",
                          )}
                        >
                          {mine ? <Check size={15} strokeWidth={3} className="text-white" /> : null}
                        </div>
                        <div className="flex-1 min-w-0 text-left">
                          <div className="text-[14.5px] font-semibold">
                            {it.name}
                            {it.alcohol ? (
                              <span className="inline-block ml-1.5 text-[10px] font-semibold px-[7px] py-0.5 rounded-full bg-tag-bg text-tag-text">
                                {alcLabel}
                              </span>
                            ) : null}
                          </div>
                          <div className="flex items-center gap-[5px] mt-[5px] min-h-[28px]">
                            {claimed ? <AvatarStack members={claimers} /> : null}
                            <span
                              className={cn(
                                "text-[11.5px]",
                                claimed ? "text-muted ml-3" : "text-terracotta font-semibold",
                              )}
                            >
                              {claimed ? `${it.claimedBy.length} คน · คนละ ${fmt(per, currency)}` : "ยังไม่มีคนเลือก"}
                            </span>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-[14.5px] font-bold">{fmt(price, currency)}</div>
                          {mine ? (
                            <div className="text-[11px] text-green font-semibold mt-0.5">คุณจ่าย {fmt(per, currency)}</div>
                          ) : null}
                        </div>
                      </button>
                    );
                  }

                  return (
                    <div key={it.id} className="bg-card border-[1.5px] border-line rounded-[15px] p-3.5 mb-[9px]">
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="text-[14.5px] font-semibold">
                          {it.name}
                          {it.alcohol ? (
                            <span className="inline-block ml-1.5 text-[10px] font-semibold px-[7px] py-0.5 rounded-full bg-tag-bg text-tag-text">
                              {alcLabel}
                            </span>
                          ) : null}
                        </div>
                        <div className="text-[14.5px] font-bold shrink-0">{fmt(price, currency)}</div>
                      </div>
                      <div className="flex flex-wrap gap-[7px] mt-[11px]">
                        {members.map((m) => (
                          <Chip
                            key={m.id}
                            active={it.claimedBy.includes(m.id)}
                            onClick={() => onToggleClaim?.(it.id, m.id)}
                            dot={{ color: m.color, initial: m.initial }}
                          >
                            {m.name}
                          </Chip>
                        ))}
                      </div>
                      <div
                        className={cn(
                          "text-[11.5px] mt-2.5",
                          claimed ? "text-muted" : "text-terracotta font-semibold",
                        )}
                      >
                        {claimed ? `${it.claimedBy.length} คน · คนละ ${fmt(per, currency)}` : "ยังไม่มีคนเลือก"}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Self-add: an invited guest adds a line they ordered themselves */}
              {onAddSelfItem && !assignMode ? (
                <div className="px-4 dt:px-0 pb-1.5">
                  {adding ? (
                    <div className="bg-card border-[1.5px] border-green rounded-[15px] p-3.5">
                      <div className="text-[13px] font-semibold text-green-dark mb-2.5">เมนูที่คุณสั่ง</div>
                      <input
                        value={aName}
                        onChange={(e) => setAName(e.target.value)}
                        placeholder="ชื่อรายการ"
                        className="w-full text-[14.5px] border-b-2 border-line-underline pb-2 mb-3 bg-transparent"
                        autoFocus
                      />
                      <div className="flex items-center gap-2.5">
                        <input
                          value={aPrice}
                          onChange={(e) => setAPrice(e.target.value.replace(/[^0-9.]/g, ""))}
                          inputMode="decimal"
                          placeholder="ราคา"
                          className="flex-1 text-[15px] font-semibold border border-line rounded-[11px] px-3.5 py-2.5 bg-inset"
                        />
                        <button
                          type="button"
                          onClick={() => setAAlc((v) => !v)}
                          className={cn(
                            "px-3 py-2.5 rounded-[11px] text-[13px] font-semibold border-[1.5px]",
                            aAlc ? "bg-tag-bg border-tag-bg text-tag-text" : "bg-inset border-line text-muted",
                          )}
                        >
                          🍺 แอลกอฮอล์
                        </button>
                      </div>
                      <div className="flex gap-2 mt-3">
                        <button
                          type="button"
                          onClick={() => setAdding(false)}
                          className="flex-1 rounded-[11px] py-2.5 text-[13.5px] font-semibold bg-inset border border-line text-secondary"
                        >
                          ยกเลิก
                        </button>
                        <button
                          type="button"
                          onClick={submitSelfItem}
                          className="flex-1 rounded-[11px] py-2.5 text-[13.5px] font-semibold bg-green text-panel"
                        >
                          เสร็จ · เพิ่มลงบิล
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <button
                        type="button"
                        onClick={() => setAdding(true)}
                        className="w-full rounded-[13px] py-3 text-[13.5px] font-semibold border-[1.5px] border-dashed border-edge bg-inset text-secondary"
                      >
                        ＋ เพิ่มรายการที่ฉันสั่งเอง
                      </button>
                      <div className="text-[11.5px] text-muted mt-1.5">
                        สั่งอะไรที่ยังไม่มีในบิล? เพิ่มเองได้เลย ระบบจะทำเครื่องหมายว่าเป็นของคุณ
                      </div>
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          ) : (
            /* equal mode */
            <div className="pt-4 px-4 dt:px-0">
              <div className="text-[13px] font-semibold text-secondary mb-[9px]">หารเท่ากันระหว่างสมาชิก</div>
              <div className="bg-card border border-line rounded-[16px] px-3.5 py-1.5">
                {equal?.rows.map((r, i) => (
                  <div
                    key={r.member.id}
                    className={cn(
                      "flex items-center gap-3 py-3",
                      i < equal.rows.length - 1 && "border-b border-divider-thin",
                    )}
                  >
                    <div
                      style={{ background: r.member.color }}
                      className="w-[34px] h-[34px] rounded-full text-white flex items-center justify-center text-[13px] font-semibold shrink-0"
                    >
                      {r.member.initial}
                    </div>
                    <div className="flex-1 text-[14.5px] font-medium">{r.member.name}</div>
                    <div className="text-[14.5px] font-bold">{fmt(r.amount, equal.currency)}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT: sticky summary (desktop only) + breakdown */}
        <div className="dt:sticky dt:top-4 dt:pt-4">
          <div className="hidden dt:block bg-card border border-line rounded-[16px] p-4 mb-4">
            <div className="text-[12.5px] text-muted">{footLabel}</div>
            <div className="text-[22px] font-bold text-green">{footAmount}</div>
            {hasUnassigned ? (
              <div className="text-[12px] text-terracotta mt-1.5">
                ยังไม่มีคนเลือก {fmt(unassigned, currency)}
              </div>
            ) : null}
            {summaryButton}
          </div>

          {showBreakdown && rc && adjReceipt && onAdjust ? (
            <div className="pt-3.5 px-4 dt:pt-0 dt:px-0">
              <div className="text-[13px] font-semibold text-secondary mx-0.5 mb-2.5">ปรับยอดรวม</div>
              <Breakdown rc={rc} receipt={adjReceipt} currency={currency} onAdjust={onAdjustDebounced} />
            </div>
          ) : null}
        </div>
      </div>

      {/* Fixed footer (mobile only — desktop uses the sticky summary above) */}
      <div className="ts-fixed fixed bottom-0 z-20 w-full max-w-[452px] dt:hidden bg-card border-t border-line px-4 pt-3.5 pb-[22px]">
        <div className="flex items-center justify-between mb-1">
          <div>
            <div className="text-[12.5px] text-muted">{footLabel}</div>
            <div className="text-[22px] font-bold text-green">{footAmount}</div>
          </div>
          {hasUnassigned ? (
            <div className="text-right text-[12px] text-terracotta max-w-[150px]">
              ยังไม่มีคนเลือก {fmt(unassigned, currency)}
            </div>
          ) : null}
        </div>
        {summaryButton}
      </div>
    </div>
  );
}
