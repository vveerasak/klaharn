import { created, ok, readJson, route } from "@/lib/api/respond";
import { getCurrentUserId } from "@/lib/auth/current-user";
import { createTrip as createTripSchema } from "@/lib/contracts/trips";
import { createTrip, listTrips } from "@/lib/repositories/trips.repo";

/** GET /api/v1/trips — trips I own or belong to, newest first. */
export const GET = route(async () => {
  const meId = await getCurrentUserId();
  const data = await listTrips(meId);
  return ok({ data });
});

/** POST /api/v1/trips — create a trip (owner = current user). */
export const POST = route(async (req) => {
  const meId = await getCurrentUserId();
  const body = createTripSchema.parse(await readJson(req));
  const trip = await createTrip(meId, body);
  return created(trip);
});
