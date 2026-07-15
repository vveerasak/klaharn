import { ok, route } from "@/lib/api/respond";
import { getShared } from "@/lib/repositories/bills.repo";

/** GET /api/v1/shared/bills/:shareSlug — public guest view of a shared bill. */
export const GET = route(async (_req, ctx) => {
  const { shareSlug } = await ctx.params;
  return ok(await getShared(shareSlug));
});
