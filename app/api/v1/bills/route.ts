import { created, ok, readJson, route } from "@/lib/api/respond";
import { getCurrentUserId } from "@/lib/auth/current-user";
import { createBill as createBillSchema } from "@/lib/contracts/bills";
import { createBill, listBills } from "@/lib/repositories/bills.repo";

/** GET /api/v1/bills — the current user's bills (light list, newest first). */
export const GET = route(async () => {
  const meId = await getCurrentUserId();
  const data = await listBills(meId);
  return ok({ data });
});

/** POST /api/v1/bills — create a bill with members + items. */
export const POST = route(async (req) => {
  const meId = await getCurrentUserId();
  const body = createBillSchema.parse(await readJson(req));
  const bill = await createBill(meId, body);
  return created(bill);
});
