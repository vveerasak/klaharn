import { created, readJson, route } from "@/lib/api/respond";
import { addBillItem } from "@/lib/contracts/bills";
import { addItem } from "@/lib/repositories/bills.repo";

/** POST /api/v1/bills/:billId/items — add an item to the bill. */
export const POST = route(async (req, ctx) => {
  const { billId } = await ctx.params;
  const body = addBillItem.parse(await readJson(req));
  return created(await addItem(billId, body));
});
