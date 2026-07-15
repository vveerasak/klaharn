"use client";

import { cn } from "@/lib/cn";

export interface ItemDraft {
  id: string;
  name: string;
  price: string;
  alcohol: boolean;
}

export const sanitizeNumber = (v: string) => v.replace(/[^0-9.]/g, "");

export function ItemsEditor({
  items,
  onName,
  onPrice,
  onAlcohol,
  onRemove,
  onAdd,
  addLabel,
  note,
  toggleIcon = "🍺",
  toggleTitle = "แอลกอฮอล์",
  namePlaceholder = "ชื่อเมนู",
}: {
  items: ItemDraft[];
  onName: (idx: number, val: string) => void;
  onPrice: (idx: number, val: string) => void;
  onAlcohol: (idx: number) => void;
  onRemove: (idx: number) => void;
  onAdd: () => void;
  addLabel: string;
  note: string;
  toggleIcon?: string;
  toggleTitle?: string;
  namePlaceholder?: string;
}) {
  return (
    <>
      {items.map((it, idx) => (
        <div key={it.id} className="flex gap-2 mb-2 items-center">
          <input
            value={it.name}
            onChange={(e) => onName(idx, e.target.value)}
            placeholder={namePlaceholder}
            className="flex-1 min-w-0 text-[14px] border border-line rounded-[10px] px-3 py-2.5 bg-inset"
          />
          <input
            value={it.price}
            onChange={(e) => onPrice(idx, sanitizeNumber(e.target.value))}
            inputMode="decimal"
            placeholder="ราคา"
            className="w-[66px] text-[14px] border border-line rounded-[10px] px-2 py-2.5 bg-inset"
          />
          <button
            type="button"
            onClick={() => onAlcohol(idx)}
            title={toggleTitle}
            className={cn(
              "w-9 h-[38px] rounded-[9px] text-[16px] shrink-0 border-[1.5px] flex items-center justify-center",
              it.alcohol ? "border-tag-text bg-tag-bg" : "border-line bg-inset grayscale opacity-45",
            )}
          >
            {toggleIcon}
          </button>
          <button
            type="button"
            onClick={() => onRemove(idx)}
            aria-label="ลบรายการ"
            className="w-[34px] h-[38px] rounded-[9px] bg-panel text-terracotta text-[18px] shrink-0 flex items-center justify-center"
          >
            ×
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={onAdd}
        className="w-full border-[1.5px] border-dashed border-edge rounded-[11px] py-[11px] text-[13.5px] font-semibold text-secondary mt-0.5"
      >
        {addLabel}
      </button>
      <p className="text-[11.5px] text-muted mt-[9px] leading-[1.5]">{note}</p>
    </>
  );
}
