"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BackHeader } from "@/components/ui/BackHeader";
import { Card, ChipDot, CurChip, FieldLabel, Chip } from "@/components/ui/primitives";
import { ItemsEditor, type ItemDraft } from "@/components/ui/ItemsEditor";
import { SaveButton } from "@/components/ui/SaveButton";
import { CURS, fmt } from "@/lib/currency";
import { MEMBER_COLORS } from "@/lib/countries";
import { uid } from "@/lib/id";
import { billTotal } from "@/lib/split";
import type { Bill, CurrencyCode } from "@/lib/types";
import { useEatStore } from "@/stores/eatStore";

interface MemberDraft {
  id: string;
  name: string;
  initial: string;
  color: string;
}

const OWNER: MemberDraft = { id: "p1", name: "คุณ", initial: "ค", color: "#4c6138" };

export default function EatCreatePage() {
  const router = useRouter();
  const addBill = useEatStore((s) => s.addBill);

  const [name, setName] = useState("");
  const [currency, setCurrency] = useState<CurrencyCode>("THB");
  const [members, setMembers] = useState<MemberDraft[]>([OWNER]);
  const [paidBy, setPaidBy] = useState("p1");
  const [newName, setNewName] = useState("");
  const [items, setItems] = useState<ItemDraft[]>([
    { id: "n1", name: "", price: "", alcohol: false },
    { id: "n2", name: "", price: "", alcohol: false },
  ]);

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
  const canSave = !!name.trim() && validItems.length > 0;

  const save = () => {
    if (!canSave) return;
    const id = uid("b");
    const bill: Bill = {
      id,
      name: name.trim(),
      icon: "🍽️",
      currency,
      paidBy,
      discountType: "percent",
      foodDiscountPct: "",
      foodDiscount: "",
      discountSplit: "proportional",
      serviceRate: "",
      vatRate: "",
      members: members.map((m) => ({ ...m, status: m.id === "p1" ? "joined" : "pending" })),
      items: validItems.map((it, i) => ({
        id: `x${i}`,
        name: it.name.trim(),
        price: parseFloat(it.price),
        claimedBy: [],
        alcohol: it.alcohol,
      })),
    };
    addBill(bill);
    router.push(`/eat/${id}`);
  };

  const inputCard = "p-[18px] mb-3.5 dt:mb-0";
  const spanCard = `${inputCard} dt:col-span-2`;

  return (
    <div className="animate-fade-in min-h-screen bg-panel pb-28">
      <BackHeader title="บิลใหม่" onBack={() => router.push("/eat")} />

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

      <SaveButton label="สร้างบิล แล้วแชร์ให้เพื่อน" onClick={save} disabled={!canSave} variant="eat" />
    </div>
  );
}
