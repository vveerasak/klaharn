"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BackHeader } from "@/components/ui/BackHeader";
import { Card, ChipDot, CurChip, FieldLabel, Chip } from "@/components/ui/primitives";
import { ItemsEditor, type ItemDraft } from "@/components/ui/ItemsEditor";
import { SaveButton } from "@/components/ui/SaveButton";
import { CURS, fmt } from "@/lib/currency";
import { MEMBER_COLORS } from "@/lib/countries";
import { uid } from "@/lib/id";
import { billTotal } from "@/lib/split";
import type { Bill, CurrencyCode, Item } from "@/lib/types";
import { useEatStore } from "@/stores/eatStore";
import { useSessionStore } from "@/stores/sessionStore";

interface MemberDraft {
  id: string;
  name: string;
  initial: string;
  color: string;
}

export default function EatCreatePage() {
  const router = useRouter();
  const editId = useSearchParams().get("edit");
  const editing = useEatStore((s) => (editId ? s.eatBills.find((b) => b.id === editId) : undefined));
  const eatHydrated = useEatStore((s) => s.eatHydrated);

  useEffect(() => {
    if (editId && eatHydrated && !editing) router.replace("/eat");
  }, [editId, eatHydrated, editing, router]);

  // Wait for the bill to load before mounting the (state-initializing) form.
  if (editId && !editing) return null;
  return <EatForm key={editId ?? "new"} editing={editing} />;
}

function EatForm({ editing }: { editing?: Bill }) {
  const router = useRouter();
  const addBill = useEatStore((s) => s.addBill);
  const editBill = useEatStore((s) => s.editBill);
  const meName = useSessionStore((s) => s.profile.name) || "คุณ";

  const [name, setName] = useState(editing?.name ?? "");
  const [currency, setCurrency] = useState<CurrencyCode>(editing?.currency ?? "THB");
  const [members, setMembers] = useState<MemberDraft[]>(
    editing
      ? editing.members.map((m) => ({ id: m.id, name: m.name, initial: m.initial, color: m.color }))
      : [{ id: "p1", name: meName, initial: Array.from(meName)[0] ?? "?", color: "#4c6138" }],
  );
  const [paidBy, setPaidBy] = useState(editing?.paidBy ?? "p1");
  const [newName, setNewName] = useState("");
  const [items, setItems] = useState<ItemDraft[]>(
    editing?.items?.length
      ? editing.items.map((it) => ({ id: it.id, name: it.name, price: String(it.price), alcohol: it.alcohol }))
      : [
          { id: "n1", name: "", price: "", alcohol: false },
          { id: "n2", name: "", price: "", alcohol: false },
        ],
  );
  const [busy, setBusy] = useState(false);

  const addMember = () => {
    const nm = newName.trim();
    if (!nm) return;
    const color = MEMBER_COLORS[members.length % MEMBER_COLORS.length];
    setMembers([...members, { id: uid("p"), name: nm, initial: Array.from(nm)[0] ?? "?", color }]);
    setNewName("");
  };
  const removeMember = (id: string) => {
    if (members.length <= 1) return;
    const next = members.filter((m) => m.id !== id);
    setMembers(next);
    if (paidBy === id) setPaidBy(next[0].id);
  };

  const setItemName = (idx: number, val: string) =>
    setItems((its) => its.map((it, i) => (i === idx ? { ...it, name: val } : it)));
  const setItemPrice = (idx: number, val: string) =>
    setItems((its) => its.map((it, i) => (i === idx ? { ...it, price: val } : it)));
  const toggleItemAlcohol = (idx: number) =>
    setItems((its) => its.map((it, i) => (i === idx ? { ...it, alcohol: !it.alcohol } : it)));
  const removeItem = (idx: number) => setItems((its) => its.filter((_, i) => i !== idx));
  const addItem = () =>
    setItems((its) => [...its, { id: uid("n"), name: "", price: "", alcohol: false }]);

  const validItems = items.filter((it) => it.name.trim() && parseFloat(it.price) > 0);
  const total = billTotal(items.map((it) => ({ ...it, price: parseFloat(it.price) || 0, claimedBy: [] })));
  const canSave = !!name.trim() && validItems.length > 0 && !busy;

  const save = async () => {
    if (!canSave) return;
    setBusy(true);
    const savedItems: Item[] = validItems.map((it, i) => ({
      id: editing?.items?.[i]?.id ?? uid("x"),
      name: it.name.trim(),
      price: parseFloat(it.price),
      claimedBy: editing?.items?.[i]?.claimedBy ?? [],
      alcohol: it.alcohol,
    }));
    const bill: Bill = {
      id: editing?.id ?? uid("b"),
      name: name.trim(),
      icon: editing?.icon ?? "🍽️",
      currency,
      paidBy,
      owner: editing?.owner ?? "p1",
      discountType: editing?.discountType ?? "percent",
      foodDiscountPct: editing?.foodDiscountPct ?? "",
      foodDiscount: editing?.foodDiscount ?? "",
      discountSplit: editing?.discountSplit ?? "proportional",
      serviceRate: editing?.serviceRate ?? "",
      vatRate: editing?.vatRate ?? "",
      members: members.map((m) => ({ ...m, status: m.id === "p1" ? "joined" : "pending" })),
      items: savedItems,
    };
    try {
      if (editing) {
        await editBill(editing.id, { name: bill.name, paidBy, members: bill.members, items: savedItems });
        router.push(`/eat/${editing.id}`);
      } else {
        const newId = await addBill(bill);
        router.push(`/eat/${newId}`);
      }
    } catch {
      setBusy(false);
    }
  };

  const inputCard = "p-[18px] mb-3.5 dt:mb-0";
  const spanCard = `${inputCard} dt:col-span-2`;

  return (
    <div className="animate-fade-in min-h-screen bg-panel pb-28">
      <BackHeader title={editing ? "แก้ไขบิล" : "บิลใหม่"} onBack={() => router.push("/eat")} />

      <div className="px-4 dt:px-7 pt-1.5 dt:grid dt:grid-cols-2 dt:gap-[14px] dt:items-start">
        <Card className={spanCard}>
          <FieldLabel>ชื่อร้าน / มื้อ</FieldLabel>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="เช่น ส้มตำแซ่บ"
            className="w-full text-[17px] font-semibold border-b-2 border-line-underline pb-2.5 pt-1.5 bg-transparent"
          />
        </Card>

        <Card className={inputCard}>
          <FieldLabel>สกุลเงิน</FieldLabel>
          <div className="flex flex-wrap gap-[7px]">
            {CURS.map((c) => (
              <CurChip key={c} label={c} active={c === currency} onClick={() => setCurrency(c)} />
            ))}
          </div>
        </Card>

        <Card className={inputCard}>
          <FieldLabel>ใครอยู่ในบิลนี้</FieldLabel>
          <div className="flex flex-wrap gap-2 mb-3">
            {members.map((m) => (
              <div
                key={m.id}
                className="flex items-center gap-1.5 rounded-full py-1.5 pl-1.5 pr-2 bg-inset border border-line"
              >
                <ChipDot color={m.color} initial={m.initial} />
                <span className="text-[13.5px] font-semibold text-secondary">{m.name}</span>
                {m.id !== "p1" ? (
                  <button
                    type="button"
                    onClick={() => removeMember(m.id)}
                    aria-label="ลบสมาชิก"
                    className="w-[18px] h-[18px] rounded-full bg-[#ece9e2] text-muted text-[14px] flex items-center justify-center leading-none"
                  >
                    ×
                  </button>
                ) : null}
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") addMember();
              }}
              placeholder="ชื่อเพื่อน"
              className="flex-1 text-[14px] border border-line rounded-[11px] px-3.5 py-[11px] bg-inset"
            />
            <button
              type="button"
              onClick={addMember}
              className="shrink-0 bg-green-tint text-green-dark rounded-[11px] px-[18px] text-[14px] font-semibold"
            >
              เพิ่ม
            </button>
          </div>
        </Card>

        <Card className={spanCard}>
          <FieldLabel>ใครสำรองจ่ายไปก่อน</FieldLabel>
          <div className="flex flex-wrap gap-2">
            {members.map((m) => (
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

        <Card className={spanCard}>
          <FieldLabel>รายการอาหาร</FieldLabel>
          <ItemsEditor
            items={items}
            onName={setItemName}
            onPrice={setItemPrice}
            onAlcohol={toggleItemAlcohol}
            onRemove={removeItem}
            onAdd={addItem}
            addLabel="+ เพิ่มเมนู"
            note="แตะ 🍺 เพื่อระบุว่าเป็นเครื่องดื่มแอลกอฮอล์ — ส่วนลดเฉพาะค่าอาหารจะไม่รวมรายการนี้"
          />
          {total > 0 ? (
            <div className="mt-3 px-3.5 py-3 bg-inset rounded-[12px] text-[13px] text-secondary">
              ยอดบิลรวม <b className="text-ink">{fmt(total, currency)}</b>
            </div>
          ) : null}
        </Card>
      </div>

      <SaveButton
        label={editing ? "บันทึกการแก้ไข" : "สร้างบิล แล้วแชร์ให้เพื่อน"}
        onClick={save}
        disabled={!canSave}
        variant="eat"
      />
    </div>
  );
}
