"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BackHeader } from "@/components/ui/BackHeader";
import { Card, ChipDot, FieldLabel, SearchBox } from "@/components/ui/primitives";
import { SaveButton } from "@/components/ui/SaveButton";
import { cn } from "@/lib/cn";
import { CURS } from "@/lib/currency";
import { COUNTRIES, MEMBER_COLORS, filterCountries, findCountry } from "@/lib/countries";
import { uid } from "@/lib/id";
import type { CurrencyCode, Member, Trip } from "@/lib/types";
import { useTripsStore } from "@/stores/tripsStore";
import { useSessionStore } from "@/stores/sessionStore";

export default function TripCreatePage() {
  const router = useRouter();
  const addTrip = useTripsStore((s) => s.addTrip);
  const home = useSessionStore((s) => s.profile.country);
  const meName = useSessionStore((s) => s.profile.name) || "คุณ";

  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const [country, setCountry] = useState<string | null>(null);
  const [currencies, setCurrencies] = useState<CurrencyCode[]>([]);

  // Members the creator adds upfront. The first is always the owner (you);
  // the rest are pre-added names a friend can claim when they join.
  interface MemberDraft { id: string; name: string; initial: string; color: string }
  const [members, setMembers] = useState<MemberDraft[]>([
    { id: "m1", name: meName, initial: Array.from(meName)[0] ?? "?", color: "#4c6138" },
  ]);
  const [newName, setNewName] = useState("");
  const addMember = () => {
    const nm = newName.trim();
    if (!nm) return;
    const color = MEMBER_COLORS[members.length % MEMBER_COLORS.length];
    setMembers((ms) => [...ms, { id: uid("m"), name: nm, initial: Array.from(nm)[0] ?? "?", color }]);
    setNewName("");
  };
  const removeMember = (id: string) =>
    setMembers((ms) => (ms.length <= 1 ? ms : ms.filter((m) => m.id !== id)));

  const sel = country ? findCountry(country) : null;
  const results = filterCountries(query, home);

  const pickCountry = (code: string) => {
    const c = findCountry(code);
    if (!c) return;
    setCountry(code);
    setCurrencies([c.cur]);
    setQuery("");
  };
  const clearCountry = () => {
    setCountry(null);
    setCurrencies([]);
  };
  const toggleCur = (cur: CurrencyCode) => {
    if (!sel || cur === sel.cur) return;
    setCurrencies((cs) => (cs.includes(cur) ? cs.filter((x) => x !== cur) : [...cs, cur]));
  };

  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!sel || busy) return;
    setBusy(true);
    const tripMembers: Member[] = members.map((m, i) => ({
      id: m.id,
      name: m.name,
      initial: m.initial,
      color: m.color,
      role: i === 0 ? "เจ้าของทริป" : "สมาชิก",
      status: i === 0 ? "joined" : "pending",
    }));
    const trip: Trip = {
      id: uid("t"), // server assigns the real id; used only for the local shape
      name: name.trim() || `ทริป${sel.name}`,
      meta: `${sel.flag} ${sel.name} · ${members.length} คน`,
      currency: sel.cur,
      currencies: [sel.cur, ...currencies.filter((x) => x !== sel.cur)],
      icon: sel.icon,
      iconBg: sel.bg,
      members: tripMembers,
      expenses: [],
    };
    try {
      const newId = await addTrip(trip);
      router.push(`/trips/${newId}`);
    } catch {
      setBusy(false);
    }
  };

  const candidates: CurrencyCode[] = sel ? [sel.cur, ...CURS.filter((c) => c !== sel.cur)] : [];

  return (
    <div className="animate-fade-in min-h-screen bg-panel pb-24">
      <BackHeader title="สร้างทริปใหม่" onBack={() => router.push("/trips")} />

      <div className="px-4 dt:px-7 pt-1.5 dt:grid dt:grid-cols-2 dt:gap-[14px] dt:items-start">
        <Card className="p-[18px] mb-3.5 dt:mb-0 dt:col-span-2">
          <FieldLabel>ชื่อทริป</FieldLabel>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="เช่น โตเกียว หน้าหนาว"
            className="w-full text-[17px] font-semibold border-b-2 border-line-underline pb-2.5 pt-1.5 bg-transparent"
          />
        </Card>

        <Card className="p-[18px] mb-3.5 dt:mb-0">
          <FieldLabel>ไปประเทศไหน</FieldLabel>
          {!sel ? (
            <div>
              <SearchBox value={query} onChange={setQuery} placeholder="ค้นหาประเทศ เช่น ญี่ปุ่น, japan" />
              <div className="mt-1.5 max-h-[290px] overflow-y-auto">
                {results.map((c) => (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => pickCountry(c.code)}
                    className="w-full flex items-center gap-2.5 px-1.5 py-3 border-b border-divider-thin text-left"
                  >
                    <span className="text-[24px] leading-none shrink-0">{c.flag}</span>
                    <span className="flex-1 text-[14.5px] font-semibold">{c.name}</span>
                    {c.code === home ? (
                      <span className="text-[10px] font-bold px-[7px] py-px rounded-full bg-green-tint text-green">
                        ที่อยู่ของคุณ
                      </span>
                    ) : null}
                    <span className="text-[11.5px] font-semibold text-muted">{c.cur}</span>
                  </button>
                ))}
                {results.length === 0 ? (
                  <div className="text-center py-[26px] px-2.5 text-[13.5px] text-muted">
                    ไม่พบประเทศนี้ ลองพิมพ์ชื่ออื่น
                  </div>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3 bg-green-tint border-[1.5px] border-green rounded-[14px] p-3.5">
              <span className="text-[26px] leading-none shrink-0">{sel.flag}</span>
              <span className="flex-1 text-[16px] font-bold text-green-dark">{sel.name}</span>
              <button type="button" onClick={clearCountry} className="text-[13px] font-semibold text-green px-2.5 py-1.5">
                เปลี่ยน
              </button>
            </div>
          )}
        </Card>

        {sel ? (
          <Card className="p-[18px] mb-3.5 dt:mb-0 animate-pop-in">
            <FieldLabel>สกุลเงินที่จะใช้ในทริป</FieldLabel>
            <div className="flex flex-wrap gap-[7px]">
              {candidates.map((c) => {
                const on = currencies.includes(c);
                const primary = c === sel.cur;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => toggleCur(c)}
                    className={cn(
                      "flex items-center gap-[5px] px-[13px] py-2 rounded-full text-[13.5px] font-semibold border-[1.5px]",
                      on ? "border-green bg-green-tint text-green-dark" : "border-line bg-card text-muted",
                    )}
                  >
                    {c}
                    {primary ? (
                      <span className="text-[10px] font-bold px-1.5 py-px rounded-full bg-green text-white">หลัก</span>
                    ) : null}
                  </button>
                );
              })}
            </div>
            <div className="text-[11.5px] text-muted mt-[11px] leading-[1.5]">
              เลือกได้หลายสกุลถ้าทริปนี้ใช้หลายเงิน · {sel.flag} {sel.cur} เป็นสกุลหลัก · เพิ่ม/ลดได้ทีหลัง
            </div>
          </Card>
        ) : null}

        <Card className="p-[18px] mb-3.5 dt:mb-0 dt:col-span-2">
          <FieldLabel>ใครไปทริปนี้บ้าง</FieldLabel>
          <div className="flex flex-wrap gap-2 mb-3">
            {members.map((m, i) => (
              <div
                key={m.id}
                className="flex items-center gap-1.5 rounded-full py-1.5 pl-1.5 pr-2 bg-inset border border-line"
              >
                <ChipDot color={m.color} initial={m.initial} />
                <span className="text-[13.5px] font-semibold text-secondary">{m.name}</span>
                {i === 0 ? (
                  <span className="text-[10px] font-bold px-1.5 py-px rounded-full bg-green text-white">คุณ</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => removeMember(m.id)}
                    aria-label="ลบสมาชิก"
                    className="w-[18px] h-[18px] rounded-full bg-[#ece9e2] text-muted text-[14px] flex items-center justify-center leading-none"
                  >
                    ×
                  </button>
                )}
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
              placeholder="ชื่อเพื่อนที่ไปด้วย"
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
          <div className="text-[11.5px] text-muted mt-[11px] leading-[1.5]">
            ใส่ชื่อเพื่อนไว้ก่อนได้เลย · ตอนเพื่อนกดลิงก์เข้ามา เลือกชื่อตัวเองได้ · เพิ่ม/ลบทีหลังได้
          </div>
        </Card>
      </div>

      <SaveButton label="สร้างทริป" onClick={save} disabled={!sel || busy} variant="green" />
    </div>
  );
}
