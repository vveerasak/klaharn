"use client";

import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { BackHeader } from "@/components/ui/BackHeader";
import { Card, CurChip, GoogleG, SearchBox } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { CURS } from "@/lib/currency";
import { COUNTRIES, filterCountries, findCountry } from "@/lib/countries";
import type { CurrencyCode } from "@/lib/types";
import { useSessionStore } from "@/stores/sessionStore";

export default function ProfilePage() {
  const router = useRouter();
  const profile = useSessionStore((s) => s.profile);
  const query = useSessionStore((s) => s.profileCountryQuery);
  const setQuery = useSessionStore((s) => s.setProfileCountryQuery);
  const setCountry = useSessionStore((s) => s.setProfileCountry);
  const setCurrency = useSessionStore((s) => s.setProfileCurrency);
  const logout = useSessionStore((s) => s.logout);

  const current = findCountry(profile.country) ?? COUNTRIES[0];
  const results = filterCountries(query);
  const curChips: CurrencyCode[] = [current.cur, ...CURS.filter((c) => c !== current.cur)];

  const onLogout = () => {
    logout();
    router.replace("/login");
  };

  return (
    <div className="animate-fade-in min-h-screen bg-panel pb-10">
      <BackHeader title="โปรไฟล์" />

      <div className="px-4 dt:px-7 pt-1.5 dt:grid dt:grid-cols-2 dt:gap-[14px] dt:items-start">
        {/* Account card */}
        <Card className="p-[18px] mb-3.5 dt:mb-0 dt:col-span-2 flex items-center gap-3.5">
          <div className="w-[54px] h-[54px] rounded-full bg-green text-white flex items-center justify-center font-bold text-[18px]">
            {profile.name}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[17px] font-bold">{profile.fullName}</div>
            <div className="text-[13px] text-muted flex items-center gap-[5px]">
              <GoogleG size={14} />
              {profile.email}
            </div>
          </div>
        </Card>

        <div className="text-[12.5px] font-semibold text-muted mx-0.5 mb-2 dt:col-span-2">ค่าเริ่มต้นของคุณ</div>

        {/* Home country */}
        <Card className="p-[18px] mb-3.5 dt:mb-0">
          <div className="text-[13.5px] font-semibold mb-1">ประเทศที่อยู่</div>
          <div className="text-[12px] text-muted mb-2.5">
            ประเทศนี้จะถูกเสนอเป็นอันดับแรกตอนสร้างทริป
          </div>
          <SearchBox
            value={query}
            onChange={setQuery}
            placeholder={`ค้นหาประเทศ · ปัจจุบัน ${current.flag} ${current.name}`}
          />
          <div className="max-h-[230px] overflow-y-auto mt-2">
            {results.map((c) => {
              const on = c.code === profile.country;
              return (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => setCountry(c.code)}
                  className={cn(
                    "w-full flex items-center gap-2.5 px-2 py-[11px] rounded-[11px] text-left",
                    on && "bg-green-tint",
                  )}
                >
                  <span className="text-[22px] leading-none shrink-0">{c.flag}</span>
                  <span className="flex-1 text-[14.5px] font-semibold">{c.name}</span>
                  {on ? <span className="text-[13px] font-bold text-green">✓</span> : null}
                  <span className="text-[11.5px] font-semibold text-muted">{c.cur}</span>
                </button>
              );
            })}
          </div>
        </Card>

        {/* Primary currency */}
        <Card className="p-[18px] mb-3.5 dt:mb-0">
          <div className="text-[13.5px] font-semibold mb-2.5">สกุลเงินหลัก</div>
          <div className="flex flex-wrap gap-[7px]">
            {curChips.map((c) => (
              <CurChip key={c} label={c} active={c === profile.currency} onClick={() => setCurrency(c)} />
            ))}
          </div>
        </Card>

        <button
          type="button"
          onClick={onLogout}
          className="w-full bg-danger-tint text-danger rounded-[14px] p-[15px] text-[14.5px] font-semibold flex items-center justify-center gap-2 dt:col-span-2 dt:mt-1"
        >
          <LogOut size={18} strokeWidth={2} />
          ออกจากระบบ
        </button>
      </div>
    </div>
  );
}
