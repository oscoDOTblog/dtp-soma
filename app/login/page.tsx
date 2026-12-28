import type { Metadata } from "next";
import { gateMode, safeNextPath } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sign in — Soma" };

export default function LoginPage({
  searchParams,
}: {
  searchParams: { error?: string; next?: string };
}) {
  if (gateMode() === "misconfigured") {
    return (
      <div className="notice login-card">
        <h1>
          Soma is locked<span aria-hidden="true">.</span>
        </h1>
        <p>
          No password has been set for this site yet. Add <code>SOMA_PASSWORD</code> to its environment
          variables and redeploy.
        </p>
      </div>
    );
  }
  const failed = searchParams.error !== undefined;
  return (
    <form className="panel login-card" method="post" action="/api/login">
      <p className="eyebrow">Private kitchen</p>
      <h1>
        Sign in<span aria-hidden="true">.</span>
      </h1>
      <input type="hidden" name="next" value={safeNextPath(searchParams.next)} />
      <div className="field">
        <label htmlFor="password">Password</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          autoFocus
          aria-invalid={failed || undefined}
          aria-describedby={failed ? "password-error" : undefined}
        />
        {failed && (
          <span id="password-error" className="error-text" role="alert">
            That password is not right. Try again.
          </span>
        )}
      </div>
      <button type="submit" className="btn btn-primary">
        Sign in
      </button>
    </form>
  );
}
