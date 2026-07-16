import { createSupabaseServerClient } from "@/lib/supabase/server";
import { unauthenticated } from "@/lib/api/respond";

/**
 * Current-user seam. Identity comes from the Supabase Auth session (the JWT
 * `sub`, which equals `profiles.id` after bootstrap). Set `AUTH_MODE=mock` in
 * the environment to bypass auth for local dev — this returns the seeded mock
 * profile and MUST NOT be enabled in production.
 */

/** Fixed uuid for the mock signed-in user (only used when AUTH_MODE=mock). */
export const MOCK_PROFILE_ID = "00000000-0000-4000-8000-000000000001";

export async function getCurrentUserId(): Promise<string | null> {
  if (process.env.AUTH_MODE === "mock") return MOCK_PROFILE_ID;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const sub = data?.claims?.sub;
  return typeof sub === "string" ? sub : null;
}

/** Throwing variant for routes that require a session (→ 401 UNAUTHENTICATED). */
export async function requireUserId(): Promise<string> {
  const id = await getCurrentUserId();
  if (!id) throw unauthenticated();
  return id;
}
