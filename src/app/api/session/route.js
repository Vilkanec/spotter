import { apiRoute, readJson } from "@/server/apiRoute";
import { logIn, logOut } from "@/server/tenantContext";

export const POST = apiRoute(async (request) => {
  const body = await readJson(request);
  await logIn(body?.login, body?.password);
  return Response.json({ ok: true });
});

export const DELETE = apiRoute(async () => {
  await logOut();
  return Response.json({ ok: true });
});
