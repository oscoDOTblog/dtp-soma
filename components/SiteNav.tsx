"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import ThemeToggle from "./ThemeToggle";

const PAGES = [
  { href: "/", label: "Library" },
  { href: "/pantry", label: "What can I make?" },
  { href: "/shopping", label: "Shopping list" },
];

export default function SiteNav() {
  const pathname = usePathname();
  const signedOut = pathname === "/login";
  return (
    <>
      {!signedOut && (
        <nav className="site-nav" aria-label="Primary">
          {PAGES.map(({ href, label }) => (
            <Link key={href} className="nav-link" href={href} aria-current={pathname === href ? "page" : undefined}>
              {label}
            </Link>
          ))}
        </nav>
      )}
      <div className="site-tools">
        <ThemeToggle />
        {!signedOut && (
          <>
            <form method="post" action="/api/logout">
              <button type="submit" className="btn btn-small btn-quiet">
                Sign out
              </button>
            </form>
            <Link className="btn btn-small btn-primary" href="/recipes/new">
              Add recipe
            </Link>
          </>
        )}
      </div>
    </>
  );
}
