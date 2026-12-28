import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, gateMode, isValidSession } from "@/lib/auth";

/** Every page and API route needs a session, except signing in itself. */
export async function middleware(request: NextRequest): Promise<NextResponse> {
  const mode = gateMode();
  if (mode === "open") return NextResponse.next();
  if (mode === "locked" && (await isValidSession(request.cookies.get(SESSION_COOKIE)?.value))) {
    return NextResponse.next();
  }

  const { pathname, search } = request.nextUrl;
  if (pathname === "/login" || pathname === "/api/login") return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Sign in to use Soma." }, { status: 401 });
  }
  const login = request.nextUrl.clone();
  login.pathname = "/login";
  login.search = "";
  if (pathname !== "/") login.searchParams.set("next", pathname + search);
  return NextResponse.redirect(login);
}

export const config = {
  // The site icons stay public, so the sign-in page has them too.
  matcher: ["/((?!_next/static|_next/image|favicon\\.ico$|icon\\.svg$|apple-icon\\.png$).*)"],
};
