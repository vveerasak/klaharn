import { ok, route } from "@/lib/api/respond";
import { getCurrentUserId } from "@/lib/auth/current-user";

/**
 * POST /api/v1/auth/session — mock login. No-op while auth is deferred.
 * Real Supabase Google OAuth (exchange code → set session cookies) wires in
 * here later; for now it just echoes the current mock user id.
 */
export const POST = route(async () => {
  const meId = await getCurrentUserId();
  return ok({ ok: true, meId });
});
