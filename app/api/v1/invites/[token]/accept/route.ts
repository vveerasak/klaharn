import { ok, route } from "@/lib/api/respond";
import { getCurrentUserId } from "@/lib/auth/current-user";
import { acceptInvite } from "@/lib/repositories/invites.repo";

/**
 * POST /api/v1/invites/:token/accept — accept an invite as the current user.
 * v1: links the profile to a pending member slot and bumps use_count.
 */
export const POST = route(async (_req, ctx) => {
  const { token } = await ctx.params;
  const meId = await getCurrentUserId();
  return ok(await acceptInvite(token, meId));
});
