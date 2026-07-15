"use client";

import type { Member } from "@/lib/types";
import { cn } from "@/lib/cn";
import { Avatar } from "@/components/ui/primitives";

export function MemberRow({ member, last }: { member: Member; last: boolean }) {
  const joined = member.status === "joined";
  return (
    <div className={cn("flex items-center gap-3 py-3", !last && "border-b border-divider-thin")}>
      <Avatar color={member.color} initial={member.initial} size={38} />
      <div className="flex-1 min-w-0">
        <div className="text-[14.5px] font-semibold">{member.name}</div>
        <div className="text-[12px] text-muted">{member.role}</div>
      </div>
      <span
        className={cn(
          "text-[11.5px] font-semibold px-2.5 py-1 rounded-full",
          joined ? "bg-green-tint text-green-dark" : "bg-pending text-terracotta",
        )}
      >
        {joined ? "เข้าร่วมแล้ว" : "รอตอบรับ"}
      </span>
    </div>
  );
}
