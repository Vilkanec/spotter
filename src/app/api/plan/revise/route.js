import { apiRoute, readJson } from "@/server/apiRoute";
import { currentServices } from "@/server/tenantContext";

export const maxDuration = 90;

export const POST = apiRoute(async (request) => {
  const { plans } = await currentServices("changePlan");
  return Response.json(await plans.revise(await readJson(request)));
});
