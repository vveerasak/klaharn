"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BackHeader } from "@/components/ui/BackHeader";
import { Card, FieldLabel, SearchBox } from "@/components/ui/primitives";
import { SaveButton } from "@/components/ui/SaveButton";
import { cn } from "@/lib/cn";
import { CURS } from "@/lib/currency";
import { COUNTRIES, filterCountries, findCountry } from "@/lib/countries";
import { uid } from "@/lib/id";
import type { CurrencyCode, Trip } from "@/lib/types";
import { useTripsStore } from "@/stores/tripsStore";
import { useSessionStore } from "@/stores/sessionStore";

export default function TripCreatePage() {
  const router = useRouter();
  const addTrip = useTripsStore((s) => s.addTrip);
  const home = useSessionStore((s) => s.profile.country);

  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const [country, setCountry] = useState<string | null>(null);
  const [currencies, setCurrencies] = useState<CurrencyCode[]>([]);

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

  const save = () => {
    if (!sel) return;
    const id = uid("t");
    const trip: Trip = {
      id,
      name: name.trim() || `ทริป${sel.name}`,
      meta: `${sel.flag} ${sel.name} · 1 คน`,
      currency: sel.cur,
      currencies: [sel.cur, ...currencies.filter((x) => x !== sel.cur)],
      icon: sel.icon,
      iconBg: sel.bg,
      members: [
        { id: "m1", name: "ปุ๊ (คุณ)", initial: "ปุ๊", color: "#4c6138", role: "เจ้าของทริป", status: "joined" },
      ],
      expenses: [],
    };
    addTrip(trip);
    router.push(`/trips/${id}`);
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
      </div>

      <SaveButton label="สร้างทริป" onClick={save} disabled={!sel} variant="green" />
    </div>
  );
}
