import { getBillInviteHeader } from "@/lib/repositories/bills.repo";
import { getTripInviteHeader } from "@/lib/repositories/trips.repo";
import { LoginForm, type InviteHeader } from "./LoginForm";

/**
 * Server component: when arriving via a share link (?next=/trips|eat/:id/join),
 * resolve the PUBLIC invite header on the server so the client form paints the
 * banner with real data on first render — no placeholder-then-replace flash.
 */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const raw = typeof sp.next === "string" ? sp.next : null;
  const next = raw && raw.startsWith("/") ? raw : null;

  let invite: InviteHeader | null = null;
  const m = next?.match(/^\/(trips|eat)\/([^/]+)\/join$/);
  if (m) {
    const [, seg, id] = m;
    try {
      invite = seg === "trips" ? await getTripInviteHeader(id) : await getBillInviteHeader(id);
    } catch {
      invite = null; // unknown/deleted target → fall back to the generic screen
    }
  }

  return <LoginForm next={next} invite={invite} />;
}
