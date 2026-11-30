import { apiRoute, readJson } from "@/server/apiRoute";
import { tenantStoreFor } from "@/server/tenantContext";
import { InputError } from "@/services/InputError";

export const GET = apiRoute(async (request, { params }) => {
  const store = await tenantStoreFor((await params).tenantId, "readSettings");
  return Response.json(store.findSettings());
});

export const PUT = apiRoute(async (request, { params }) => {
  const store = await tenantStoreFor((await params).tenantId, "changeSettings");
  const body = await readJson(request);
  if (typeof body?.strictRules !== "boolean") throw new InputError("strictRules turi būti true arba false.");

  store.saveSettings({ strictRules: body.strictRules });
  return Response.json(store.findSettings());
});
