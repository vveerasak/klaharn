"use client";

import type { Expense, Trip } from "@/lib/types";
import { expNet, expToHome } from "@/lib/split";
import { fmt } from "@/lib/currency";
import { cn } from "@/lib/cn";
import { useSessionStore } from "@/stores/sessionStore";

export function ExpenseCard({
  trip,
  expense,
  onOpen,
}: {
  trip: Trip;
  expense: Expense;
  onOpen: () => void;
}) {
  const homeCur = useSessionStore((s) => s.profile.currency);
  const net = expNet(trip, expense);
  const home = expToHome(expense, homeCur, net);
  const payer = trip.members.find((m) => m.id === expense.paidBy);
  const isItems = expense.splitMode === "items";
  const manual = !!expense.manualRate && parseFloat(expense.manualRate) > 0 && expense.currency !== homeCur;

  return (
    <button
      type="button"
      onClick={onOpen}
      className="w-full text-left flex items-center gap-[13px] bg-card border border-line rounded-[16px] p-3.5 mb-2.5 dt:mb-0 animate-slide-up-row"
    >
      <div className="w-11 h-11 rounded-[13px] bg-inset border border-line-underline flex items-center justify-center text-[21px] shrink-0">
        {expense.icon}
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-[15px] font-semibold truncate">{expense.title}</div>
        <div className="text-[12px] text-muted mt-[3px] flex items-center gap-1.5">
          <span>{payer?.name} จ่าย</span>
          <span>·</span>
          <span className={cn("font-semibold", isItems ? "text-terracotta" : "text-green")}>
            {isItems ? "แยกรายการ" : "หารเท่ากัน"}
          </span>
        </div>
      </div>
      <div className="text-right shrink-0">
        <div className="text-[15.5px] font-bold">{fmt(net, expense.currency)}</div>
        {expense.currency !== homeCur ? (
          <div className="text-[11px] text-muted mt-0.5">
            ≈ {fmt(home, homeCur)}
            {manual ? " · เรทเอง" : ""}
          </div>
        ) : null}
      </div>
    </button>
  );
}
