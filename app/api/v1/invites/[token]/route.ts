import { ok, route } from "@/lib/api/respond";
import { getInvitePreview } from "@/lib/repositories/invites.repo";

/**
 * GET /api/v1/invites/:token — public join-screen preview.
 * 404 if the invite is missing/revoked/expired/exhausted.
 */
export const GET = route(async (_req, ctx) => {
  const { token } = await ctx.params;
  return ok(await getInvitePreview(token));
});
