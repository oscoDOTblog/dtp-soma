import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SESSION_DAYS, createSession, gateMode, isCorrectPassword, isValidSession, safeNextPath } from "./auth";

beforeEach(() => vi.stubEnv("SOMA_PASSWORD", "olive oil and patience"));
afterEach(() => vi.unstubAllEnvs());

describe("gateMode", () => {
  it("locks when a password is set", () => {
    expect(gateMode()).toBe("locked");
  });

  it("is open without a password only outside production", () => {
    vi.stubEnv("SOMA_PASSWORD", "  ");
    vi.stubEnv("NODE_ENV", "development");
    expect(gateMode()).toBe("open");
    vi.stubEnv("NODE_ENV", "production");
    expect(gateMode()).toBe("misconfigured");
  });
});

describe("password and session", () => {
  it("accepts only the right password", async () => {
    expect(await isCorrectPassword("olive oil and patience")).toBe(true);
    expect(await isCorrectPassword("olive oil")).toBe(false);
    expect(await isCorrectPassword("")).toBe(false);
  });

  it("never accepts anything when no password is set", async () => {
    const token = await createSession();
    vi.stubEnv("SOMA_PASSWORD", "");
    expect(await isCorrectPassword("")).toBe(false);
    expect(await isValidSession(token)).toBe(false);
  });

  it("rejects expired, edited, and malformed sessions", async () => {
    const token = await createSession();
    expect(await isValidSession(token)).toBe(true);
    expect(await isValidSession(token, Date.now() + (SESSION_DAYS + 1) * 86_400_000)).toBe(false);
    const [expires, signature] = token.split(".");
    expect(await isValidSession(`${Number(expires) + 1}.${signature}`)).toBe(false);
    expect(await isValidSession(`${token}.x`)).toBe(false);
    expect(await isValidSession(undefined)).toBe(false);
    expect(await isValidSession("nonsense")).toBe(false);
  });

  it("signs everyone out when the password changes", async () => {
    const token = await createSession();
    vi.stubEnv("SOMA_PASSWORD", "something else");
    expect(await isValidSession(token)).toBe(false);
  });
});

describe("safeNextPath", () => {
  it("keeps local paths and refuses other sites", () => {
    expect(safeNextPath("/recipes/omurice?x=1")).toBe("/recipes/omurice?x=1");
    for (const bad of ["//evil.com", "/\\evil.com", "/\t/evil.com", "https://evil.com", "/.//evil.com", "/login", "/api/recipes", undefined]) {
      expect(safeNextPath(bad)).toBe("/");
    }
  });
});
