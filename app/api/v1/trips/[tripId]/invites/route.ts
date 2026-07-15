import { created, ok, readJson, route } from "@/lib/api/respond";
import { getCurrentUserId } from "@/lib/auth/current-user";
import { createInvite as createInviteSchema } from "@/lib/contracts/trips";
import { createInvite, listTripInvites } from "@/lib/repositories/invites.repo";

/** GET /api/v1/trips/:tripId/invites — invites for the trip, newest first. */
export const GET = route(async (_req, ctx) => {
  const { tripId } = await ctx.params;
  const data = await listTripInvites(tripId);
  return ok({ data });
});

/** POST /api/v1/trips/:tripId/invites — mint a shareable invite link. */
export const POST = route(async (req, ctx) => {
  const { tripId } = await ctx.params;
  const meId = await getCurrentUserId();
  const body = createInviteSchema.parse(await readJson(req));
  const invite = await createInvite(meId, { tripId, ...body });
  return created(invite);
});
