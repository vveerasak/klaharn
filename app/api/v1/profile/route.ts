import { ok, readJson, route } from "@/lib/api/respond";
import { requireUserId } from "@/lib/auth/current-user";
import { updateProfile as updateProfileSchema } from "@/lib/contracts/reference";
import { getProfile, updateProfile } from "@/lib/repositories/reference.repo";

/** GET /api/v1/profile — the current user's profile. */
export const GET = route(async () => {
  const meId = await requireUserId();
  const profile = await getProfile(meId);
  return ok(profile);
});

/** PATCH /api/v1/profile — update the current user's profile. */
export const PATCH = route(async (req) => {
  const meId = await requireUserId();
  const body = updateProfileSchema.parse(await readJson(req));
  const profile = await updateProfile(meId, body);
  return ok(profile);
});
