"use client";

import { useRouter } from "next/navigation";
import { GoogleG } from "@/components/ui/primitives";
import { useSessionStore } from "@/stores/sessionStore";

export default function LoginPage() {
  const router = useRouter();
  const login = useSessionStore((s) => s.login);
  const profileReady = useSessionStore((s) => s.profileReady);

  // Wire to real Google OAuth (NextAuth) here later. First-time users go through
  // profile setup; returning users (already set up) land straight in the app.
  const onLogin = () => {
    if (profileReady) {
      login();
      router.replace("/eat");
    } else {
      router.replace("/onboarding");
    }
  };

  return (
    <div className="min-h-screen bg-canvas flex justify-center">
      <div className="w-full max-w-[452px] min-h-screen flex flex-col bg-green text-panel animate-fade-in shadow-panel dt:shadow-none dt:max-w-none dt:justify-center dt:items-center">
        <div className="flex-1 flex flex-col justify-center px-[30px] py-10 dt:flex-none dt:items-center dt:text-center dt:max-w-[480px]">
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
        </div>

        <div className="px-6 pb-11 dt:w-full dt:max-w-[400px]">
          <button
            type="button"
            onClick={onLogin}
            className="w-full bg-white text-ink rounded-[14px] p-4 text-[15.5px] font-semibold flex items-center justify-center gap-[11px] shadow-[0_8px_24px_rgba(0,0,0,0.18)]"
          >
            <GoogleG size={20} />
            เข้าสู่ระบบด้วย Google
          </button>
          <p className="text-[11.5px] opacity-70 text-center mt-4 leading-[1.5]">
            การเข้าใช้งานถือว่ายอมรับข้อกำหนดและนโยบายความเป็นส่วนตัว
          </p>
        </div>
      </div>
    </div>
  );
}
