"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import ThemeToggle from "./ThemeToggle";

export default function SiteNav() {
  const pathname = usePathname();
  if (pathname === "/login") {
    return (
      <nav className="site-nav" aria-label="Primary">
        <ThemeToggle />
      </nav>
    );
  }
  return (
    <nav className="site-nav" aria-label="Primary">
      <ThemeToggle />
      <form method="post" action="/api/logout">
        <button type="submit" className="btn btn-small btn-quiet">
          Sign out
        </button>
      </form>
      <Link className="btn btn-small" href="/">
        Library
      </Link>
      <Link className="btn btn-small btn-primary" href="/recipes/new">
        Add recipe
      </Link>
    </nav>
  );
}
