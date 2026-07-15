"use client";

import type { CurrencyCode, Receipt } from "@/lib/types";
import type { ReceiptComputation } from "@/lib/split";
import { SYM, fmt } from "@/lib/currency";
import { cn } from "@/lib/cn";

export type Adjustments = Partial<
  Pick<
    Receipt,
    | "discountType"
    | "foodDiscountPct"
    | "foodDiscount"
    | "discountSplit"
    | "serviceRate"
    | "vatRate"
  >
>;

const sanitize = (v: string) => v.replace(/[^0-9.]/g, "");

const segMini = (active: boolean) =>
  cn(
    "text-[12.5px] font-bold px-[11px] py-[5px] rounded-[8px]",
    active ? "bg-ink text-panel" : "text-muted",
  );

const togGl = (on: boolean) =>
  cn(
    "text-[12px] font-semibold px-[13px] py-1.5 rounded-full border-[1.5px]",
    on ? "border-green bg-green-tint text-green-dark" : "border-edge bg-card text-muted",
  );

const asStr = (v: number | string) => (v ? String(v) : "");

interface BreakdownLabels {
  food: string;
  alc: string;
  discount: string;
}

const DEFAULT_LABELS: BreakdownLabels = {
  food: "รายการปกติ",
  alc: "🚫 ไม่รวมส่วนลด",
  discount: "ส่วนลด",
};

export function Breakdown({
  rc,
  receipt,
  currency,
  onAdjust,
  labels = DEFAULT_LABELS,
}: {
  rc: ReceiptComputation;
  receipt: Receipt;
  currency: CurrencyCode;
  onAdjust: (patch: Adjustments) => void;
  labels?: BreakdownLabels;
}) {
  const sym = SYM[currency];
  const isPct = receipt.discountType === "percent";

  return (
    <div className="bg-card border border-line rounded-[16px] px-4 py-3.5">
      <div className="flex justify-between py-[5px] text-[13.5px] text-secondary">
        <span>{labels.food}</span>
        <span className="font-semibold text-ink">{fmt(rc.foodSub, currency)}</span>
      </div>

      {rc.alcSub > 0.5 ? (
        <div className="flex justify-between py-[5px] text-[13.5px] text-secondary">
          <span className="whitespace-nowrap">{labels.alc}</span>
          <span className="font-semibold text-ink">{fmt(rc.alcSub, currency)}</span>
        </div>
      ) : null}

      <div className="pt-[9px] pb-[5px] mt-1 border-t border-divider-thin">
        <div className="flex justify-between items-center text-[13.5px] text-secondary">
          <span>{labels.discount}</span>
          <div className="flex items-center gap-2">
            {rc.disc > 0.5 ? (
              <span className="font-semibold text-terracotta">-{fmt(rc.disc, currency)}</span>
            ) : null}
            <div className="flex gap-0.5 bg-divider rounded-[9px] p-[3px]">
              <button type="button" className={segMini(isPct)} onClick={() => onAdjust({ discountType: "percent" })}>
                %
              </button>
              <button type="button" className={segMini(!isPct)} onClick={() => onAdjust({ discountType: "amount" })}>
                {sym}
              </button>
            </div>
            {isPct ? (
              <div className="flex items-center gap-0.5 bg-inset border border-line rounded-[9px] px-[9px] py-1.5">
                <input
                  value={asStr(receipt.foodDiscountPct)}
                  onChange={(e) => onAdjust({ foodDiscountPct: sanitize(e.target.value) })}
                  inputMode="decimal"
                  placeholder="0"
                  className="w-[30px] text-right text-[14px] font-bold text-terracotta bg-transparent"
                />
                <span className="text-muted">%</span>
              </div>
            ) : (
              <div className="flex items-center gap-0.5 bg-inset border border-line rounded-[9px] px-[9px] py-1.5">
                <span className="text-muted">{sym}</span>
                <input
                  value={asStr(receipt.foodDiscount)}
                  onChange={(e) => onAdjust({ foodDiscount: sanitize(e.target.value) })}
                  inputMode="decimal"
                  placeholder="0"
                  className="w-[50px] text-right text-[14px] font-bold text-terracotta bg-transparent"
                />
              </div>
            )}
          </div>
        </div>
        {!isPct ? (
          <div className="flex items-center gap-[7px] mt-2.5">
            <span className="text-[12px] text-muted">เฉลี่ยแบบ</span>
            <button type="button" className={togGl(!rc.equalSplit)} onClick={() => onAdjust({ discountSplit: "proportional" })}>
              ตามที่กิน
            </button>
            <button type="button" className={togGl(rc.equalSplit)} onClick={() => onAdjust({ discountSplit: "equal" })}>
              หารเท่ากัน
            </button>
          </div>
        ) : null}
      </div>

      <div className="flex justify-between items-center py-[9px] text-[13.5px] text-secondary border-t border-divider-thin">
        <span>Service charge</span>
        <div className="flex items-center gap-2.5">
          {rc.scRate > 0 ? <span className="font-semibold text-ink">+{fmt(rc.service, currency)}</span> : null}
          <div className="flex items-center gap-0.5 bg-inset border border-line rounded-[9px] px-[9px] py-1.5">
            <input
              value={asStr(receipt.serviceRate)}
              onChange={(e) => onAdjust({ serviceRate: sanitize(e.target.value) })}
              inputMode="decimal"
              placeholder="0"
              className="w-8 text-right text-[14px] font-bold text-ink bg-transparent"
            />
            <span className="text-muted">%</span>
          </div>
        </div>
      </div>

      <div className="flex justify-between items-center py-[9px] text-[13.5px] text-secondary">
        <span>VAT</span>
        <div className="flex items-center gap-2.5">
          {rc.vatRate > 0 ? <span className="font-semibold text-ink">+{fmt(rc.vat, currency)}</span> : null}
          <div className="flex items-center gap-0.5 bg-inset border border-line rounded-[9px] px-[9px] py-1.5">
            <input
              value={asStr(receipt.vatRate)}
              onChange={(e) => onAdjust({ vatRate: sanitize(e.target.value) })}
              inputMode="decimal"
              placeholder="0"
              className="w-8 text-right text-[14px] font-bold text-ink bg-transparent"
            />
            <span className="text-muted">%</span>
          </div>
        </div>
      </div>

      <div className="flex justify-between pt-[9px] pb-[3px] text-[15.5px] font-bold border-t border-divider-thin mt-0.5">
        <span>รวมสุทธิ</span>
        <span className="text-green">{fmt(rc.net, currency)}</span>
      </div>
    </div>
  );
}
