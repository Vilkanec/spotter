import { cookies } from "next/headers";
import { GeminiClient } from "@/ai/GeminiClient";
import { PlanGenerator } from "@/core/PlanGenerator";
import { OnboardingService } from "@/services/OnboardingService";
import { PlanService } from "@/services/PlanService";
import { findUser, findUserForLogin, openDatabase } from "@/storage/database";
import { verifyPassword } from "@/storage/passwords";
import { TenantStore } from "@/storage/TenantStore";
import { AccessError, authorize, createSessionToken, readSessionToken, SESSION_MAX_AGE_SECONDS } from "./access";

const SESSION_COOKIE = "spotter_session";

const ai = new GeminiClient(process.env.GEMINI_API_KEY, process.env.GEMINI_MODEL ?? "gemini-3.8-flash");

// Only the open connection is cached here. All request data is read from the database each time.
function database() {
  globalThis.spotterDatabase ??= openDatabase(process.env.DATABASE_PATH ?? "data/spotter.db");
  return globalThis.spotterDatabase;
}

function sessionSecret() {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is not set. See .env.example.");
  return secret;
}

export async function currentUser() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const userId = token ? readSessionToken(token, sessionSecret()) : null;
  return userId ? findUser(database(), userId) : null;
}

async function requireUser() {
  const user = await currentUser();
  if (!user) throw new AccessError(401, "Prisijunk.");
  return user;
}

export async function currentTenant() {
  const user = await requireUser();
  const store = new TenantStore(database(), user.tenantId);
  return { ...store.findTenant(), settings: store.findSettings() };
}

// The tenant comes from the session, never from the request, so the services cannot reach another client.
export async function currentServices(action) {
  const user = await requireUser();
  if (action) authorize(user, user.tenantId, action);
  const store = new TenantStore(database(), user.tenantId);
  return {
    onboarding: new OnboardingService(store, ai),
    plans: new PlanService(store, new PlanGenerator(ai)),
  };
}

// For routes that name a tenant in the URL: checks the tenant and the role before giving its store.
export async function tenantStoreFor(tenantId, action) {
  const user = await currentUser();
  authorize(user, tenantId, action);
  return new TenantStore(database(), tenantId);
}

export async function logIn(login, password) {
  const user = typeof login === "string" ? findUserForLogin(database(), login.trim().toLowerCase()) : null;
  if (!user || typeof password !== "string" || !verifyPassword(password, user.passwordHash)) {
    throw new AccessError(401, "Neteisingas prisijungimo vardas arba slaptažodis.");
  }
  (await cookies()).set(SESSION_COOKIE, createSessionToken(user.id, sessionSecret()), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export async function logOut() {
  (await cookies()).delete(SESSION_COOKIE);
}
