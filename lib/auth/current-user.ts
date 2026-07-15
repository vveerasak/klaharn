/**
 * Current-user seam. Login is deferred (design §8), so this returns a stable
 * mock profile id. At Google-OAuth cutover this is the ONLY change:
 *   const { data } = await supabase.auth.getClaims();
 *   return data?.claims.sub ?? null;
 */

/** Fixed uuid for the mock signed-in user (matches the seeded profile). */
export const MOCK_PROFILE_ID = "00000000-0000-4000-8000-000000000001";

export async function getCurrentUserId(): Promise<string> {
  return MOCK_PROFILE_ID;
}

/** Throwing variant for routes that require a session. */
export async function requireUserId(): Promise<string> {
  const id = await getCurrentUserId();
  if (!id) throw new Error("UNAUTHENTICATED");
  return id;
}
