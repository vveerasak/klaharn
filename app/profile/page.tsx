"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { BackHeader } from "@/components/ui/BackHeader";
import { Avatar, SearchBox } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { COUNTRIES, filterCountries, findCountry } from "@/lib/countries";
import { AUTH_LIVE } from "@/lib/auth/mode";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useSessionStore } from "@/stores/sessionStore";

export default function ProfilePage() {
  const router = useRouter();
  const profile = useSessionStore((s) => s.profile);
  const setProfileName = useSessionStore((s) => s.setProfileName);
  const setCountry = useSessionStore((s) => s.setProfileCountry);
  const logout = useSessionStore((s) => s.logout);

  const [changing, setChanging] = useState(false);
  const [query, setQuery] = useState("");

  const current = findCountry(profile.country) ?? COUNTRIES[0];
  const results = filterCountries(query, profile.country);

  const pickCountry = (code: string) => {
    setCountry(code);
    setQuery("");
    setChanging(false);
  };

  const onLogout = async () => {
    if (AUTH_LIVE) {
      try {
        await createSupabaseBrowserClient().auth.signOut();
      } catch {
        // fall through — still clear local state below
      }
    }
    logout();
    router.replace("/login");
  };

  return (
    <div className="animate-fade-in min-h-screen bg-panel pb-10">
      <BackHeader title="โปรไฟล์" />

      <div className="px-4 dt:px-7 pt-1.5">
        {/* Identity */}
        <div className="flex items-center gap-3.5 mb-6 mt-1">
          <Avatar color="#4c6138" initial={Array.from(profile.name || "?")[0] ?? "?"} size={54} />
          <div className="min-w-0">
            <div className="text-[18px] font-bold truncate">{profile.name || "ยังไม่ได้ตั้งชื่อ"}</div>
            <div className="text-[12.5px] text-muted">
              {current.flag} {current.name} · {profile.currency}
            </div>
          </div>
        </div>

        {/* Name */}
        <div className="text-[12.5px] font-semibold text-muted mx-0.5 mb-2">ชื่อของคุณ</div>
        <input
          value={profile.name}
          onChange={(e) => setProfileName(e.target.value)}
          placeholder="ชื่อที่แสดงให้เพื่อนเห็น"
          className="w-full text-[18px] font-semibold border-b-2 border-line-underline pb-2.5 bg-transparent"
        />

        {/* Home country */}
        <div className="text-[12.5px] font-semibold text-muted mx-0.5 mt-7 mb-2">ประเทศที่อยู่</div>
        {!changing ? (
          <div className="flex items-center gap-3 bg-green-tint border-[1.5px] border-green rounded-[14px] p-3.5">
            <span className="text-[26px] leading-none shrink-0">{current.flag}</span>
            <div className="flex-1 min-w-0">
              <div className="text-[16px] font-bold text-green-dark">{current.name}</div>
              <div className="text-[12px] text-green-sub">สกุลหลัก {current.cur} · เสนอเป็นอันดับแรกตอนสร้างทริป</div>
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
            <div className="mt-2 bg-card border border-line rounded-[14px] px-1.5 max-h-[260px] overflow-y-auto">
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

        <button
          type="button"
          onClick={onLogout}
          className="w-full bg-danger-tint text-danger rounded-[14px] p-[15px] text-[14.5px] font-semibold flex items-center justify-center gap-2 mt-8"
        >
          <LogOut size={18} strokeWidth={2} />
          ออกจากระบบ
        </button>
      </div>
    </div>
  );
}
