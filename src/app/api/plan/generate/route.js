import { apiRoute } from "@/server/apiRoute";
import { currentServices } from "@/server/tenantContext";

export const maxDuration = 90;

export const POST = apiRoute(async () => {
  const { plans } = await currentServices("changePlan");
  return Response.json(await plans.generate());
});
