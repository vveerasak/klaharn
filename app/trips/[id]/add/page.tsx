"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { BackHeader } from "@/components/ui/BackHeader";
import { Card, Chip, CurChip, FieldLabel } from "@/components/ui/primitives";
import { ItemsEditor, type ItemDraft } from "@/components/ui/ItemsEditor";
import { SaveButton } from "@/components/ui/SaveButton";
import { cn } from "@/lib/cn";
import { ALL_CURRENCIES, fmt, rateOn } from "@/lib/currency";
import { effMe, tripCurs } from "@/lib/split";
import { uid } from "@/lib/id";
import type { CurrencyCode, Expense, Item, SplitMode, Trip } from "@/lib/types";
import { useTripsStore } from "@/stores/tripsStore";
import { useSessionStore } from "@/stores/sessionStore";

const ICONS = ["🍽️", "🚕", "🎟️", "☕", "🛍️", "🏨", "🍜"];
const TODAY = new Date().toISOString().slice(0, 10);
const rateLabel = (r: number) => Number(r.toFixed(r < 1 ? 4 : 2)).toLocaleString("en-US");

export default function AddExpensePage() {
  const router = useRouter();
  const tripId = String(useParams().id);
  const editId = useSearchParams().get("edit");
  const trip = useTripsStore((s) => s.trips.find((t) => t.id === tripId));
  const hydrated = useTripsStore((s) => s.hydrated);

  useEffect(() => {
    if (hydrated && !trip) router.replace("/trips");
  }, [hydrated, trip, router]);

  if (!trip) return null;
  const editing = editId ? trip.expenses.find((e) => e.id === editId) : undefined;
  // Key on the edit target so the form re-inits if the trip loads after mount.
  return <AddExpenseForm key={editId ?? "new"} trip={trip} editing={editing} />;
}

function AddExpenseForm({ trip, editing }: { trip: Trip; editing?: Expense }) {
  const router = useRouter();
  const addExpense = useTripsStore((s) => s.addExpense);
  const editExpense = useTripsStore((s) => s.editExpense);
  const addCurrency = useTripsStore((s) => s.addCurrency);
  const joinedAs = useSessionStore((s) => s.joinedAs);
  const homeCur = useSessionStore((s) => s.profile.currency);

  const [title, setTitle] = useState(editing?.title ?? "");
  const [amount, setAmount] = useState(editing ? String(editing.amount) : "");
  const [currency, setCurrency] = useState<CurrencyCode>(editing?.currency ?? trip.currency);
  const [paidBy, setPaidBy] = useState(editing?.paidBy ?? effMe(trip, joinedAs));
  const [splitMode, setSplitMode] = useState<SplitMode>(editing?.splitMode ?? "equal");
  const [participants, setParticipants] = useState<string[]>(
    editing?.participants ?? trip.members.map((m) => m.id),
  );
  const [date, setDate] = useState(editing?.date ?? TODAY);
  const [rateMode, setRateMode] = useState<"auto" | "manual">(editing?.manualRate ? "manual" : "auto");
  const [manualRate, setManualRate] = useState(editing?.manualRate ?? "");
  const [items, setItems] = useState<ItemDraft[]>(
    editing?.items?.length
      ? editing.items.map((it) => ({ id: it.id, name: it.name, price: String(it.price), alcohol: it.alcohol }))
      : [
          { id: "n1", name: "", price: "", alcohol: false },
          { id: "n2", name: "", price: "", alcohol: false },
        ],
  );
  const [curExpand, setCurExpand] = useState(false);

  const amt = parseFloat(amount) || 0;
  const curs = tripCurs(trip);
  const addable = ALL_CURRENCIES.filter((c) => !curs.includes(c));
  const showFx = currency !== homeCur;
  const autoRate = rateOn(currency, date) / rateOn(homeCur, date);
  const mr = parseFloat(manualRate) || 0;
  const homeRate = showFx ? (rateMode === "manual" && mr > 0 ? mr : autoRate) : 1;
  const convHome = amt * homeRate;
  const primRate = currency === trip.currency ? 1 : rateOn(currency, date) / rateOn(trip.currency, date);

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
    void addCurrency(trip.id, c);
    setCurrency(c);
    setCurExpand(false);
  };

  const validItems = items.filter((it) => it.name.trim() && parseFloat(it.price) > 0);
  const canSave = !!title.trim() && (splitMode === "items" ? validItems.length > 0 : amt > 0);

  const save = () => {
    if (!canSave) return;
    const icon = editing?.icon ?? ICONS[trip.expenses.length % ICONS.length];
    const savedItems: Item[] =
      splitMode === "items"
        ? validItems.map((it, i) => ({
            id: editing?.items?.[i]?.id ?? `i${i}`,
            name: it.name.trim(),
            price: parseFloat(it.price),
            claimedBy: editing?.items?.[i]?.claimedBy ?? [],
            alcohol: it.alcohol,
          }))
        : [];
    const finalAmount = splitMode === "items" ? savedItems.reduce((s, it) => s + it.price, 0) : amt;
    const manual = showFx && rateMode === "manual" && mr > 0 ? manualRate.trim() : undefined;
    const base: Omit<Expense, "id"> = {
      title: title.trim(),
      icon,
      amount: finalAmount,
      currency,
      paidBy,
      splitMode,
      participants: participants.length ? participants : trip.members.map((m) => m.id),
      items: savedItems,
      date,
      manualRate: manual,
      discountType: editing?.discountType ?? "percent",
      foodDiscountPct: editing?.foodDiscountPct ?? "",
      foodDiscount: editing?.foodDiscount ?? "",
      discountSplit: editing?.discountSplit ?? "proportional",
      serviceRate: editing?.serviceRate ?? "",
      vatRate: editing?.vatRate ?? "",
    };
    const dest = (id: string) =>
      splitMode === "items" ? `/trips/${trip.id}/split/${id}` : `/trips/${trip.id}`;
    if (editing) {
      void editExpense(trip.id, editing.id, base);
      router.push(dest(editing.id));
    } else {
      void addExpense(trip.id, { id: uid("e"), ...base });
      router.push(`/trips/${trip.id}`);
    }
  };

  const perHead = fmt((amt * primRate) / Math.max(1, participants.length), trip.currency);
  const modeBtn = (active: boolean) =>
    cn(
      "flex-1 text-left rounded-[13px] p-[13px] border-[1.5px]",
      active ? "bg-green-tint border-green text-green-dark" : "bg-inset border-line text-secondary",
    );
  const fxBtn = (active: boolean) =>
    cn(
      "flex-1 rounded-[11px] py-2 text-[13px] font-semibold border-[1.5px]",
      active ? "bg-green-tint border-green text-green-dark" : "bg-inset border-line text-secondary",
    );

  return (
    <div className="animate-fade-in min-h-screen bg-panel pb-24">
      <BackHeader
        title={editing ? "แก้ไขค่าใช้จ่าย" : "เพิ่มค่าใช้จ่าย"}
        onBack={() => router.push(`/trips/${trip.id}`)}
      />

      <div className="px-4 dt:px-7 pt-1.5">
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
          {showFx && amt > 0 ? (
            <div className="text-[12px] text-muted mt-2.5">
              ≈ {fmt(convHome, homeCur)} (สกุลของคุณ)
            </div>
          ) : null}
        </Card>

        <Card className="p-[18px] mb-3.5">
          <FieldLabel>วันที่</FieldLabel>
          <input
            type="date"
            value={date}
            max={TODAY}
            onChange={(e) => setDate(e.target.value)}
            className="w-full text-[15px] font-medium border-b-2 border-line-underline pb-2 bg-transparent"
          />
        </Card>

        {showFx ? (
          <Card className="p-[18px] mb-3.5">
            <FieldLabel>อัตราแลกเปลี่ยน → {homeCur}</FieldLabel>
            <div className="flex gap-2 mb-3">
              <button type="button" onClick={() => setRateMode("auto")} className={fxBtn(rateMode === "auto")}>
                ใช้เรทของวันนั้น
              </button>
              <button type="button" onClick={() => setRateMode("manual")} className={fxBtn(rateMode === "manual")}>
                ใส่เรทเอง
              </button>
            </div>
            {rateMode === "auto" ? (
              <div>
                <div className="inline-block px-3 py-1.5 rounded-[10px] bg-inset text-[13px] font-semibold text-ink">
                  1 {currency} ≈ {rateLabel(autoRate)} {homeCur}
                </div>
                <div className="text-[11.5px] text-muted mt-2">ใช้เรทตลาดของวันที่เลือก — เลือกย้อนหลังได้</div>
              </div>
            ) : (
              <div>
                <div className="flex items-center gap-2 text-[15px] font-semibold">
                  <span>1 {currency} =</span>
                  <input
                    value={manualRate}
                    onChange={(e) => setManualRate(e.target.value.replace(/[^0-9.]/g, ""))}
                    inputMode="decimal"
                    placeholder="0"
                    className="w-24 border-b-2 border-line-underline pb-1 bg-transparent text-center"
                  />
                  <span>{homeCur}</span>
                </div>
                <div className="text-[11.5px] text-muted mt-2">
                  ใช้ตอนแลกเงินเก็บไว้ล่วงหน้า — ไม่ใช่เรทตัดจริงของวันนั้น
                </div>
              </div>
            )}
          </Card>
        ) : null}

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

      <SaveButton
        label={editing ? "บันทึกการแก้ไข" : "บันทึกค่าใช้จ่าย"}
        onClick={save}
        disabled={!canSave}
        variant="green"
      />
    </div>
  );
}
