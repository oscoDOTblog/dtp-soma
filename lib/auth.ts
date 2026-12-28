/**
 * Single shared password for the whole site. Runs in both the Edge middleware
 * and Node route handlers, so it only uses Web Crypto.
 *
 * The session cookie is `<expiry>.<signature>`, signed with a key derived from
 * SOMA_PASSWORD. Nothing is stored server-side, and changing the password
 * signs every device out.
 */

export const SESSION_COOKIE = "soma_session";
export const SESSION_DAYS = 90;

const encoder = new TextEncoder();

export type GateMode = "open" | "locked" | "misconfigured";

/**
 * - `locked`: a password is set and required.
 * - `open`: no password, local development only.
 * - `misconfigured`: no password in production. Refuse everything rather than
 *   quietly serving a public site.
 */
export function gateMode(): GateMode {
  if (sitePassword()) return "locked";
  return process.env.NODE_ENV === "production" ? "misconfigured" : "open";
}

function sitePassword(): string | null {
  const password = process.env.SOMA_PASSWORD?.trim();
  return password ? password : null;
}

async function hmac(secret: string, message: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(message)));
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Compare without revealing where the first difference is. */
function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function isCorrectPassword(attempt: string): Promise<boolean> {
  const password = sitePassword();
  if (!password) return false;
  // Hash both sides first so the comparison does not depend on length.
  const [a, b] = await Promise.all([
    hmac("soma-password-check", attempt.trim()),
    hmac("soma-password-check", password),
  ]);
  return constantTimeEqual(toHex(a), toHex(b));
}

export async function createSession(now: number = Date.now()): Promise<string> {
  const password = sitePassword();
  if (!password) throw new Error("SOMA_PASSWORD is not set.");
  const expires = String(now + SESSION_DAYS * 24 * 60 * 60 * 1000);
  return `${expires}.${toHex(await hmac(password, `soma-session:${expires}`))}`;
}

export async function isValidSession(token: string | undefined, now: number = Date.now()): Promise<boolean> {
  const password = sitePassword();
  if (!password || !token) return false;
  const [expires, signature, extra] = token.split(".");
  if (!expires || !signature || extra !== undefined || !/^\d+$/.test(expires)) return false;
  if (Number(expires) <= now) return false;
  return constantTimeEqual(signature, toHex(await hmac(password, `soma-session:${expires}`)));
}

/** Only ever send people back to a path on this site after signing in. */
export function safeNextPath(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/")) return "/";
  try {
    const url = new URL(value, "http://soma.invalid");
    if (url.origin !== "http://soma.invalid" || url.pathname.startsWith("//")) return "/";
    if (url.pathname === "/login" || url.pathname.startsWith("/api/")) return "/";
    return url.pathname + url.search;
  } catch {
    return "/";
  }
}
