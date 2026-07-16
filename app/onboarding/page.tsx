"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { SearchBox } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { COUNTRIES, filterCountries, findCountry } from "@/lib/countries";
import { AUTH_LIVE } from "@/lib/auth/mode";
import { apiPatch } from "@/lib/api/client";
import type { CurrencyCode } from "@/lib/types";
import { useSessionStore } from "@/stores/sessionStore";

export default function OnboardingPage() {
  const router = useRouter();
  const next = useSearchParams().get("next");
  const setupProfile = useSessionStore((s) => s.setupProfile);

  const [name, setName] = useState("");
  const [country, setCountry] = useState("TH");
  const [currency, setCurrency] = useState<CurrencyCode>("THB");
  const [changing, setChanging] = useState(false);
  const [query, setQuery] = useState("");

  const current = findCountry(country) ?? COUNTRIES[0];
  const results = filterCountries(query, country);

  const pickCountry = (code: string) => {
    const c = findCountry(code);
    if (!c) return;
    setCountry(code);
    setCurrency(c.cur);
    setQuery("");
    setChanging(false);
  };

  const [busy, setBusy] = useState(false);
  const canSave = !!name.trim() && !busy;
  const save = async () => {
    if (!canSave) return;
    // Live mode: persist the profile to the DB (the auth user already exists);
    // the client store still holds it for display.
    if (AUTH_LIVE) {
      setBusy(true);
      try {
        await apiPatch("/profile", {
          displayName: name.trim(),
          countryCode: country,
          defaultCurrency: currency,
        });
      } catch {
        setBusy(false);
        return;
      }
    }
    setupProfile({ name, country, currency });
    router.replace(next || "/eat");
  };

  const col = "w-full max-w-[600px] mx-auto px-6 dt:px-8";

  return (
    <div className="min-h-screen dt:h-screen dt:overflow-hidden bg-panel flex flex-col animate-fade-in">
      {/* Header band (full-bleed) */}
      <div className="shrink-0 bg-green text-panel pt-[56px] pb-7 dt:pt-14 dt:pb-9">
        <div className={col}>
          <div className="w-14 h-14 rounded-[18px] bg-white/[0.16] flex items-center justify-center text-[26px]">
            👋
          </div>
          <div className="text-[26px] dt:text-[30px] font-bold mt-4">ตั้งค่าโปรไฟล์</div>
          <div className="text-[13.5px] dt:text-[15px] opacity-85 mt-1.5 leading-[1.5] max-w-[440px]">
            บอกชื่อและประเทศที่อยู่ของคุณ — ใช้แสดงให้เพื่อนในทริปเห็น และตั้งสกุลเงินเริ่มต้นให้
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-y-auto py-6 dt:py-8">
        <div className={col}>
          {/* Name */}
          <div className="text-[12.5px] font-semibold text-muted mx-0.5 mb-2">ชื่อของคุณ</div>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="เช่น ปุ๊, บอส, มิ้นท์"
            autoFocus
            className="w-full text-[18px] font-semibold border-b-2 border-line-underline pb-2.5 bg-transparent"
          />

          {/* Home country — defaults to Thailand, tap เปลี่ยน to switch */}
          <div className="text-[12.5px] font-semibold text-muted mx-0.5 mt-7 mb-2">ประเทศที่อยู่</div>
          {!changing ? (
            <div className="flex items-center gap-3 bg-green-tint border-[1.5px] border-green rounded-[14px] p-3.5">
              <span className="text-[26px] leading-none shrink-0">{current.flag}</span>
              <div className="flex-1 min-w-0">
                <div className="text-[16px] font-bold text-green-dark">{current.name}</div>
                <div className="text-[12px] text-green-sub">สกุลหลัก {current.cur}</div>
              </div>
              <button
                type="button"
                onClick={() => setChanging(true)}
                className="text-[13px] font-semibold text-green px-2.5 py-1.5"
              >
                เปลี่ยน
              </button>
            </div>
          ) : (
            <div>
              <SearchBox value={query} onChange={setQuery} placeholder="ค้นหาประเทศ เช่น ญี่ปุ่น, japan" />
              <div className="mt-2 bg-card border border-line rounded-[14px] px-1.5 max-h-[220px] overflow-y-auto">
                {results.map((c, i) => (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => pickCountry(c.code)}
                    className={cn(
                      "w-full flex items-center gap-2.5 px-2 py-[11px] text-left",
                      i < results.length - 1 && "border-b border-divider-thin",
                    )}
                  >
                    <span className="text-[22px] leading-none shrink-0">{c.flag}</span>
                    <span className="flex-1 text-[14.5px] font-semibold">{c.name}</span>
                    <span className="text-[11.5px] font-semibold text-muted">{c.cur}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Footer band (in-flow) */}
      <div className="shrink-0 bg-panel border-t border-line py-4 dt:py-5">
        <div className={col}>
          <button
            type="button"
            onClick={save}
            disabled={!canSave}
            className={cn(
              "w-full rounded-[15px] py-4 text-[15.5px] font-bold",
              canSave ? "bg-green text-panel" : "bg-edge text-muted",
            )}
          >
            เริ่มใช้งาน
          </button>
        </div>
      </div>
    </div>
  );
}
