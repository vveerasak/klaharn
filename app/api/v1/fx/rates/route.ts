import { ok, route } from "@/lib/api/respond";
import { listFxRates } from "@/lib/repositories/reference.repo";

/** GET /api/v1/fx/rates — fx rates newest-first (rates are integer bps). */
export const GET = route(async () => {
  const data = await listFxRates();
  return ok({ data });
});
