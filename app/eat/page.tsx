"use client";

import { useRouter } from "next/navigation";
import { Eyebrow, SectionLabel } from "@/components/ui/primitives";
import { Fab } from "@/components/ui/Fab";
import { BillCard } from "@/components/eat/BillCard";
import { useEatStore } from "@/stores/eatStore";
import { useSessionStore } from "@/stores/sessionStore";

export default function EatHomePage() {
  const router = useRouter();
  const bills = useEatStore((s) => s.eatBills);
  const profile = useSessionStore((s) => s.profile);

  return (
    <div className="animate-fade-in-fast pb-[150px]">
      <header className="bg-terracotta text-on-accent pt-[56px] px-[22px] pb-5 dt:pt-9 dt:px-[34px] dt:pb-[22px]">
        <div className="flex items-center justify-between">
          <div>
            <Eyebrow className="opacity-75">Quick Split · หารบิล</Eyebrow>
            <div className="text-[26px] font-bold mt-1">หารค่าอาหาร</div>
          </div>
          <button
            type="button"
            aria-label="โปรไฟล์"
            onClick={() => router.push("/profile")}
            className="w-11 h-11 rounded-full bg-white/[0.18] flex items-center justify-center font-bold text-[15px]"
          >
            {profile.name}
          </button>
        </div>
        <p className="text-[13.5px] opacity-85 mt-3 leading-[1.5] max-w-[300px]">
          สร้างบิล → แชร์ให้เพื่อน → แต่ละคนเลือกเฉพาะที่ตัวเองกิน ไม่ต้องสร้างทริป
        </p>
      </header>

      <div className="px-4 dt:px-7 pt-[18px]">
        <SectionLabel className="mx-0.5 mb-3">บิลล่าสุด</SectionLabel>
        <div className="dt:grid dt:grid-cols-2 dt:gap-[14px] dt:items-start">
          {bills.map((b) => (
            <BillCard key={b.id} bill={b} onOpen={() => router.push(`/eat/${b.id}`)} />
          ))}
        </div>
      </div>

      <Fab label="หารบิลใหม่" variant="eat" onClick={() => router.push("/eat/new")} />
    </div>
  );
}
