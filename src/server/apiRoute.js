import { AiUnavailableError } from "@/ai/GeminiClient";
import { InputError } from "@/services/InputError";
import { AccessError } from "./access";

export function apiRoute(handler) {
  return async (request, context) => {
    try {
      return await handler(request, context);
    } catch (error) {
      if (error instanceof AccessError) return Response.json({ error: error.message }, { status: error.status });
      if (error instanceof InputError) return Response.json({ error: error.message }, { status: 400 });
      if (error instanceof AiUnavailableError) {
        return Response.json({ error: "Asistentas šiuo metu nepasiekiamas. Pabandyk po akimirkos." }, { status: 503 });
      }
      console.error(error);
      return Response.json({ error: "Kažkas nepavyko." }, { status: 500 });
    }
  };
}

export async function readJson(request) {
  try {
    return await request.json();
  } catch {
    throw new InputError("Užklausos turinys turi būti tinkamas JSON.");
  }
}
