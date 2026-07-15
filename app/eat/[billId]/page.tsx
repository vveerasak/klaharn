"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { SplitView } from "@/components/split/SplitView";
import { billTotal } from "@/lib/split";
import { fmt } from "@/lib/currency";
import { useEatStore } from "@/stores/eatStore";

export default function EatSplitPage() {
  const router = useRouter();
  const billId = String(useParams().billId);
  const bill = useEatStore((s) => s.eatBills.find((b) => b.id === billId));
  const toggleClaim = useEatStore((s) => s.toggleClaim);

  useEffect(() => {
    if (!bill) router.replace("/eat");
  }, [bill, router]);

  if (!bill) return null;

  const payer = bill.members.find((m) => m.id === bill.paidBy);
  const meta = `${fmt(billTotal(bill.items), bill.currency)} · ${payer?.name ?? ""} จ่ายไปก่อน`;

  return (
    <SplitView
      title={bill.name}
      meta={meta}
      members={bill.members}
      currency={bill.currency}
      isItems
      items={bill.items}
      receipt={bill}
      showBreakdown={false}
      isEat
      itemNoun="เมนู"
      takeVerb="กิน"
      alcLabel="แอลกอฮอล์"
      onToggleClaim={(itemId, memberId) => toggleClaim(bill.id, itemId, memberId)}
      onBack={() => router.push("/eat")}
      onSummary={() => router.push(`/eat/${bill.id}/summary`)}
    />
  );
}
