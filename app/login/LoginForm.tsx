"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { GoogleG } from "@/components/ui/primitives";
import { AUTH_LIVE } from "@/lib/auth/mode";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useSessionStore } from "@/stores/sessionStore";

export interface InviteHeader {
  kind: "trip" | "bill";
  name: string;
  icon: string | null;
  ownerName: string | null;
}

/**
 * Client login form. `invite` is resolved on the SERVER (page.tsx) and passed in
 * already-filled, so the invite banner renders with real data on first paint —
 * no placeholder-then-replace flash.
 */
export function LoginForm({ next, invite }: { next: string | null; invite: InviteHeader | null }) {
  const router = useRouter();
  const login = useSessionStore((s) => s.login);
  const profileReady = useSessionStore((s) => s.profileReady);
  const [busy, setBusy] = useState(false);

  const onLogin = async () => {
    if (AUTH_LIVE) {
      setBusy(true);
      const supabase = createSupabaseBrowserClient();
      const cb = `${window.location.origin}/auth/callback${next ? `?next=${encodeURIComponent(next)}` : ""}`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: cb },
      });
      if (error) setBusy(false);
      return;
    }
    if (profileReady) {
      login();
      router.replace(next || "/eat");
    } else {
      router.replace(next ? `/onboarding?next=${encodeURIComponent(next)}` : "/onboarding");
    }
  };

  return (
    <div className="min-h-screen bg-canvas flex justify-center">
      <div className="w-full max-w-[452px] min-h-screen flex flex-col bg-green text-panel animate-fade-in shadow-panel dt:shadow-none dt:max-w-none dt:justify-center dt:items-center">
        <div className="flex-1 flex flex-col justify-center px-[30px] py-10 dt:flex-none dt:items-center dt:text-center dt:max-w-[480px]">
          {invite ? (
            <>
              <div className="w-16 h-16 rounded-[19px] bg-white/[0.16] flex items-center justify-center text-[34px]">
                {invite.icon ?? (invite.kind === "trip" ? "🧳" : "🍽️")}
              </div>
              <div className="text-[15px] opacity-85 mt-[26px]">
                {invite.ownerName ? `${invite.ownerName} ชวนคุณ` : "คุณได้รับคำเชิญ"}
                {invite.kind === "trip" ? "เข้าร่วมทริป" : "มาหารบิล"}
              </div>
              <h1 className="text-[30px] font-bold mt-1.5 leading-[1.15]">{invite.name}</h1>
              <p className="text-[14px] opacity-85 mt-3.5 leading-[1.55] max-w-[320px]">
                เข้าสู่ระบบด้วย Google เพื่อ
                {invite.kind === "trip" ? "เข้าไปช่วยเติมค่าใช้จ่าย" : "ดูว่าคุณต้องจ่ายเท่าไหร่"} แล้วเลือกชื่อของคุณ
              </p>
            </>
          ) : (
            <>
              <div className="w-16 h-16 rounded-[19px] bg-white/[0.16] flex items-center justify-center text-[34px] font-bold">
                ₿
              </div>
              <h1 className="text-[34px] font-bold mt-[26px] leading-[1.15]">
                หารเงินทริป
                <br />
                ไม่ต้องปวดหัว
              </h1>
              <p className="text-[15px] opacity-85 mt-3.5 leading-[1.55] max-w-[300px]">
                จดค่าใช้จ่ายร่วมกัน หารค่าอาหารรายเมนู แล้วสรุปว่าใครต้องโอนใครเท่าไหร่ — ครบในที่เดียว
              </p>
            </>
          )}
        </div>

        <div className="px-6 pb-11 dt:w-full dt:max-w-[400px]">
          <button
            type="button"
            onClick={onLogin}
            disabled={busy}
            className="w-full bg-white text-ink rounded-[14px] p-4 text-[15.5px] font-semibold flex items-center justify-center gap-[11px] shadow-[0_8px_24px_rgba(0,0,0,0.18)] disabled:opacity-70"
          >
            <GoogleG size={20} />
            {busy ? "กำลังพาไป Google…" : invite ? "เข้าสู่ระบบเพื่อเข้าร่วม" : "เข้าสู่ระบบด้วย Google"}
          </button>
          <p className="text-[11.5px] opacity-70 text-center mt-4 leading-[1.5]">
            การเข้าใช้งานถือว่ายอมรับข้อกำหนดและนโยบายความเป็นส่วนตัว
          </p>
        </div>
      </div>
    </div>
  );
}
