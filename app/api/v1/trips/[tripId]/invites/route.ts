import { created, ok, readJson, route } from "@/lib/api/respond";
import { requireUserId } from "@/lib/auth/current-user";
import { createInvite as createInviteSchema } from "@/lib/contracts/trips";
import { createInvite, listTripInvites } from "@/lib/repositories/invites.repo";
import { requireTripOwner } from "@/lib/repositories/trips.repo";

/** GET /api/v1/trips/:tripId/invites — invites for the trip (owner only; tokens). */
export const GET = route(async (_req, ctx) => {
  const { tripId } = await ctx.params;
  const meId = await requireUserId();
  await requireTripOwner(tripId, meId);
  const data = await listTripInvites(tripId);
  return ok({ data });
});

/** POST /api/v1/trips/:tripId/invites — mint a shareable invite link (owner only). */
export const POST = route(async (req, ctx) => {
  const { tripId } = await ctx.params;
  const meId = await requireUserId();
  await requireTripOwner(tripId, meId);
  const body = createInviteSchema.parse(await readJson(req));
  const invite = await createInvite(meId, { tripId, ...body });
  return created(invite);
});
