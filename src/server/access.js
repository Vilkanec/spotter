import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

// Which roles may do which action. To change who may do what, change only this table.
export const PERMISSIONS = {
  readSettings: ["admin", "member"],
  changeSettings: ["admin"],
  // Members follow the plan and tick what they did; only the admin creates or changes the plan and profile.
  changePlan: ["admin"],
};

export function can(user, action) {
  return PERMISSIONS[action].includes(user.role);
}

export class AccessError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// The tenant id from the URL is never trusted: it must be the signed-in user's own tenant.
export function authorize(user, tenantId, action) {
  if (!user) throw new AccessError(401, "Prisijunk.");
  if (user.tenantId !== tenantId) throw new AccessError(403, "Neturi prieigos prie šio kliento duomenų.");
  if (!can(user, action)) {
    throw new AccessError(403, "Šį veiksmą gali atlikti tik kliento administratorius.");
  }
}

// The session lives in a signed cookie, not in server memory, so any server process with the same
// SESSION_SECRET can serve the next request.
export function createSessionToken(userId, secret, now = Date.now()) {
  const payload = `${userId}.${now + SESSION_MAX_AGE_SECONDS * 1000}`;
  return `${payload}.${sign(payload, secret)}`;
}

export function readSessionToken(token, secret, now = Date.now()) {
  const separator = token.lastIndexOf(".");
  const payload = token.slice(0, separator);
  const expected = Buffer.from(sign(payload, secret));
  const actual = Buffer.from(token.slice(separator + 1));
  if (separator < 0 || actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;

  const [userId, expiresAt] = payload.split(".");
  return Number(expiresAt) > now ? userId : null;
}

function sign(payload, secret) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}
