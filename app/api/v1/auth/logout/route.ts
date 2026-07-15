import { noContent, route } from "@/lib/api/respond";

/**
 * POST /api/v1/auth/logout — mock logout. No-op while auth is deferred.
 * Real Supabase sign-out (clear session cookies) wires in here later.
 */
export const POST = route(async () => {
  return noContent();
});
