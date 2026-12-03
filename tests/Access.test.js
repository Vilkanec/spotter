import { describe, expect, it } from "vitest";
import { authorize, createSessionToken, readSessionToken } from "@/server/access";
import { findUser, findUserForLogin, openDatabase } from "@/storage/database";
import { verifyPassword } from "@/storage/passwords";

const SECRET = "test-secret";
const database = openDatabase(":memory:");
const alex = findUser(database, "alex");
const tomas = findUser(database, "tomas");

describe("Login", () => {
  it("accepts the right password and rejects a wrong one", () => {
    const user = findUserForLogin(database, "alex");
    expect(verifyPassword("demo123", user.passwordHash)).toBe(true);
    expect(verifyPassword("wrong", user.passwordHash)).toBe(false);
  });

  it("reads a valid session and rejects a changed, foreign or expired one", () => {
    const token = createSessionToken("alex", SECRET, 0);
    expect(readSessionToken(token, SECRET, 1000)).toBe("alex");
    expect(readSessionToken(token.replace("alex", "rita"), SECRET, 1000)).toBeNull();
    expect(readSessionToken(token, "other-secret", 1000)).toBeNull();
    expect(readSessionToken(token, SECRET, 8 * 24 * 60 * 60 * 1000)).toBeNull();
  });
});

describe("Access to client data", () => {
  it("rejects a request that names another client's id", () => {
    expect(() => authorize(alex, "rita", "readSettings")).toThrow(expect.objectContaining({ status: 403 }));
    expect(() => authorize(alex, "rita", "changeSettings")).toThrow(expect.objectContaining({ status: 403 }));
  });

  it("lets an admin change settings and the plan, but not a member of the same client", () => {
    expect(() => authorize(alex, "alex", "changeSettings")).not.toThrow();
    expect(() => authorize(alex, "alex", "changePlan")).not.toThrow();
    expect(() => authorize(tomas, "alex", "readSettings")).not.toThrow();
    expect(() => authorize(tomas, "alex", "changeSettings")).toThrow(expect.objectContaining({ status: 403 }));
    expect(() => authorize(tomas, "alex", "changePlan")).toThrow(expect.objectContaining({ status: 403 }));
  });

  it("asks to log in when there is no session", () => {
    expect(() => authorize(null, "alex", "readSettings")).toThrow(expect.objectContaining({ status: 401 }));
  });
});
