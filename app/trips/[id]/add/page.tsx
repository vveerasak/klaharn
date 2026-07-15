"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { BackHeader } from "@/components/ui/BackHeader";
import { Card, Chip, CurChip, FieldLabel } from "@/components/ui/primitives";
import { ItemsEditor, type ItemDraft } from "@/components/ui/ItemsEditor";
import { SaveButton } from "@/components/ui/SaveButton";
import { cn } from "@/lib/cn";
import { ALL_CURRENCIES, fmt, toBase } from "@/lib/currency";
import { tripCurs } from "@/lib/split";
import { uid } from "@/lib/id";
import { CURRENT_USER_ID } from "@/lib/constants";
import type { CurrencyCode, Expense, SplitMode } from "@/lib/types";
import { useTripsStore } from "@/stores/tripsStore";

const ICONS = ["🍽️", "🚕", "🎟️", "☕", "🛍️", "🏨", "🍜"];

export default function AddExpensePage() {
  const router = useRouter();
  const tripId = String(useParams().id);
  const trip = useTripsStore((s) => s.trips.find((t) => t.id === tripId));
  const addExpense = useTripsStore((s) => s.addExpense);
  const addCurrency = useTripsStore((s) => s.addCurrency);

  // The shell gates rendering until the store is hydrated, so `trip` is
  // available at first render — initialize form state directly from it.
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState<CurrencyCode>(() => trip?.currency ?? "THB");
  const [paidBy, setPaidBy] = useState(CURRENT_USER_ID);
  const [splitMode, setSplitMode] = useState<SplitMode>("equal");
  const [participants, setParticipants] = useState<string[]>(
    () => trip?.members.map((m) => m.id) ?? [],
  );
  const [items, setItems] = useState<ItemDraft[]>([
    { id: "n1", name: "", price: "", alcohol: false },
    { id: "n2", name: "", price: "", alcohol: false },
  ]);
  const [curExpand, setCurExpand] = useState(false);

  useEffect(() => {
    if (!trip) router.replace("/trips");
  }, [trip, router]);

  if (!trip) return null;

  const amt = parseFloat(amount) || 0;
  const curs = tripCurs(trip);
  const addable = ALL_CURRENCIES.filter((c) => !curs.includes(c));

  const toggleItemName = (idx: number, val: string) =>
    setItems((its) => its.map((it, i) => (i === idx ? { ...it, name: val } : it)));
  const toggleItemPrice = (idx: number, val: string) =>
    setItems((its) => its.map((it, i) => (i === idx ? { ...it, price: val } : it)));
  const toggleItemAlcohol = (idx: number) =>
    setItems((its) => its.map((it, i) => (i === idx ? { ...it, alcohol: !it.alcohol } : it)));
  const removeItem = (idx: number) => setItems((its) => its.filter((_, i) => i !== idx));
  const addItem = () => setItems((its) => [...its, { id: uid("n"), name: "", price: "", alcohol: false }]);

  const togglePart = (id: string) =>
    setParticipants((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const addCurToExpense = (c: CurrencyCode) => {
    addCurrency(trip.id, c);
    setCurrency(c);
    setCurExpand(false);
  };

  const validItems = items.filter((it) => it.name.trim() && parseFloat(it.price) > 0);
  const canSave = !!title.trim() && (splitMode === "items" ? validItems.length > 0 : amt > 0);

  const save = () => {
    if (!canSave) return;
    const icon = ICONS[trip.expenses.length % ICONS.length];
    const savedItems =
      splitMode === "items"
        ? validItems.map((it, i) => ({
            id: `i${i}`,
            name: it.name.trim(),
            price: parseFloat(it.price),
            claimedBy: [],
            alcohol: it.alcohol,
          }))
        : [];
    const finalAmount =
      splitMode === "items" ? savedItems.reduce((s, it) => s + it.price, 0) : amt;
    const id = uid("e");
    const exp: Expense = {
      id,
      title: title.trim(),
      icon,
      amount: finalAmount,
      currency,
      paidBy,
      splitMode,
      participants: participants.length ? participants : trip.members.map((m) => m.id),
      items: savedItems,
      discountType: "percent",
      foodDiscountPct: "",
      foodDiscount: "",
      discountSplit: "proportional",
      serviceRate: "",
      vatRate: "",
    };
    addExpense(trip.id, exp);
    router.push(splitMode === "items" ? `/trips/${trip.id}/split/${id}` : `/trips/${trip.id}`);
  };

  const perHead = fmt(toBase(amt, currency, trip.currency) / Math.max(1, participants.length), trip.currency);
  const modeBtn = (active: boolean) =>
    cn(
      "flex-1 text-left rounded-[13px] p-[13px] border-[1.5px]",
      active ? "bg-green-tint border-green text-green-dark" : "bg-inset border-line text-secondary",
    );

  return (
    <div className="animate-fade-in min-h-screen bg-panel pb-24">
      <BackHeader title="เพิ่มค่าใช้จ่าย" onBack={() => router.push(`/trips/${trip.id}`)} />

      <div className="px-4 dt:px-7 pt-1.5">
        {/* Title + amount + currency */}
        <Card className="p-[18px] mb-3.5">
          <FieldLabel>รายการ</FieldLabel>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="เช่น มื้อเย็น Izakaya"
            className="w-full text-[17px] font-semibold border-b-2 border-line-underline pb-2.5 pt-1.5 bg-transparent"
          />
          <div className="flex gap-3 mt-[18px] items-end">
            <div className="flex-1">
              <FieldLabel>จำนวนเงิน</FieldLabel>
              <input
                value={amount}
                onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
                inputMode="decimal"
                placeholder="0"
                className="w-full text-[26px] font-bold border-b-2 border-line-underline pb-2 bg-transparent"
              />
            </div>
            <div className="w-24">
              <FieldLabel>สกุลเงิน</FieldLabel>
              <div className="flex flex-wrap gap-[5px]">
                {curs.map((c) => (
                  <CurChip key={c} label={c} active={c === currency} onClick={() => setCurrency(c)} />
                ))}
                {addable.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setCurExpand((v) => !v)}
                    className="px-2 py-1.5 rounded-[8px] text-[12px] font-bold border-[1.5px] border-dashed border-edge bg-inset text-secondary"
                  >
                    ＋
                  </button>
                ) : null}
              </div>
            </div>
          </div>
          {curExpand ? (
            <div className="mt-3 pt-3 border-t border-divider-thin">
              <div className="text-[11px] text-muted mb-1.5">เพิ่มสกุลเงินอื่นเข้าทริป</div>
              <div className="flex flex-wrap gap-[5px]">
                {addable.map((c) => (
                  <CurChip key={c} label={c} active={false} onClick={() => addCurToExpense(c)} />
                ))}
              </div>
            </div>
          ) : null}
          {currency !== trip.currency && amt > 0 ? (
            <div className="text-[12px] text-muted mt-2.5">
              ≈ {fmt(toBase(amt, currency, trip.currency), trip.currency)} (สกุลหลักของทริป)
            </div>
          ) : null}
        </Card>

        {/* Payer */}
        <Card className="p-[18px] mb-3.5">
          <FieldLabel>ใครจ่าย</FieldLabel>
          <div className="flex flex-wrap gap-2">
            {trip.members.map((m) => (
              <Chip
                key={m.id}
                active={m.id === paidBy}
                onClick={() => setPaidBy(m.id)}
                dot={{ color: m.color, initial: m.initial }}
              >
                {m.name}
              </Chip>
            ))}
          </div>
        </Card>

        {/* Split mode */}
        <Card className="p-[18px] mb-3.5">
          <FieldLabel>วิธีหาร</FieldLabel>
          <div className="flex gap-2 mb-3.5">
            <button type="button" onClick={() => setSplitMode("equal")} className={modeBtn(splitMode === "equal")}>
              <div className="text-[14px] font-semibold">หารเท่ากัน</div>
              <div className="text-[11.5px] opacity-70 mt-0.5">แบ่งทุกคนเท่า ๆ กัน</div>
            </button>
            <button type="button" onClick={() => setSplitMode("items")} className={modeBtn(splitMode === "items")}>
              <div className="text-[14px] font-semibold">แยกรายการ</div>
              <div className="text-[11.5px] opacity-70 mt-0.5">แต่ละคนเลือกของตัวเอง</div>
            </button>
          </div>

          {splitMode === "equal" ? (
            <div>
              <FieldLabel>หารกับใครบ้าง</FieldLabel>
              <div className="flex flex-wrap gap-2">
                {trip.members.map((m) => (
                  <Chip
                    key={m.id}
                    active={participants.includes(m.id)}
                    onClick={() => togglePart(m.id)}
                    dot={{ color: m.color, initial: m.initial }}
                  >
                    {m.name}
                  </Chip>
                ))}
              </div>
              {amt > 0 && participants.length > 0 ? (
                <div className="mt-3.5 px-3.5 py-3 bg-inset rounded-[12px] text-[13px] text-secondary">
                  คนละ <b className="text-ink">{perHead}</b> · {participants.length} คน
                </div>
              ) : null}
            </div>
          ) : (
            <div>
              <FieldLabel>รายการ</FieldLabel>
              <ItemsEditor
                items={items}
                onName={toggleItemName}
                onPrice={toggleItemPrice}
                onAlcohol={toggleItemAlcohol}
                onRemove={removeItem}
                onAdd={addItem}
                addLabel="+ เพิ่มรายการ"
                toggleIcon="🚫"
                toggleTitle="ไม่รวมส่วนลด"
                namePlaceholder="ชื่อรายการ"
                note="แตะ 🚫 กันรายการที่โปรไม่ลด (เช่น เหล้า/ค่าบริการ) · ตั้งส่วนลด/VAT/service charge ได้ในหน้าถัดไป · เพื่อนเลือกของตัวเองได้เลย"
              />
            </div>
          )}
        </Card>
      </div>

      <SaveButton label="บันทึกค่าใช้จ่าย" onClick={save} disabled={!canSave} variant="green" />
    </div>
  );
}
