"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { SplitView } from "@/components/split/SplitView";
import { billTotal } from "@/lib/split";
import { fmt } from "@/lib/currency";
import { uid } from "@/lib/id";
import { useEatStore } from "@/stores/eatStore";
import { useSessionStore } from "@/stores/sessionStore";

export default function EatSplitPage() {
  const router = useRouter();
  const billId = String(useParams().billId);
  const bill = useEatStore((s) => s.eatBills.find((b) => b.id === billId));
  const toggleClaim = useEatStore((s) => s.toggleClaim);
  const addBillItem = useEatStore((s) => s.addBillItem);
  const eatHydrated = useEatStore((s) => s.eatHydrated);
  const eatJoinedAs = useSessionStore((s) => s.eatJoinedAs);

  useEffect(() => {
    if (eatHydrated && !bill) router.replace("/eat");
  }, [eatHydrated, bill, router]);

  if (!bill) return null;

  const payer = bill.members.find((m) => m.id === bill.paidBy);
  const meta = `${fmt(billTotal(bill.items), bill.currency)} · ${payer?.name ?? ""} จ่ายไปก่อน`;
  const origin = typeof window !== "undefined" ? window.location.origin : "";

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
      initialMeId={eatJoinedAs[bill.id]}
      onToggleClaim={(itemId, memberId) => toggleClaim(bill.id, itemId, memberId)}
      onAddSelfItem={(draft, meId) =>
        addBillItem(bill.id, {
          id: uid("x"),
          name: draft.name,
          price: draft.price,
          alcohol: draft.alcohol,
          claimedBy: [meId],
          addedBy: meId,
        })
      }
      onBack={() => router.push("/eat")}
      onSummary={() => router.push(`/eat/${bill.id}/summary`)}
      onEdit={() => router.push(`/eat/new?edit=${bill.id}`)}
      shareLink={`${origin}/eat/${bill.id}/join`}
    />
  );
}
