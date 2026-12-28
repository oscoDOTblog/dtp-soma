import {
  SESSION_COOKIE,
  SESSION_DAYS,
  createSession,
  gateMode,
  isCorrectPassword,
  safeNextPath,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

function redirectTo(location: string, cookie?: string): Response {
  const headers = new Headers({ Location: location, "Cache-Control": "no-store" });
  if (cookie) headers.set("Set-Cookie", cookie);
  return new Response(null, { status: 303, headers });
}

/** Plain form post, so signing in works without JavaScript. */
export async function POST(request: Request): Promise<Response> {
  const mode = gateMode();
  if (mode === "open") return redirectTo("/");
  if (mode === "misconfigured") return redirectTo("/login");

  const form = await request.formData().catch(() => null);
  const attempt = form?.get("password");
  const next = safeNextPath(form?.get("next"));

  if (typeof attempt !== "string" || !(await isCorrectPassword(attempt))) {
    // Slows down guessing; a long password does the real work.
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const params = new URLSearchParams({ error: "1" });
    if (next !== "/") params.set("next", next);
    return redirectTo(`/login?${params.toString()}`);
  }

  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  const maxAge = SESSION_DAYS * 24 * 60 * 60;
  return redirectTo(
    next,
    `${SESSION_COOKIE}=${await createSession()}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure}`,
  );
}
