import type { Metadata } from "next";
import Link from "next/link";
import SiteNav from "@/components/SiteNav";
import "@fontsource-variable/space-grotesk";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "./styles/motion-lab-tokens.css";
import "./styles/project-file-cards.css";
import "./globals.css";

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("soma-theme");if(t!=="light"&&t!=="dark"){t=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";}document.documentElement.dataset.theme=t;}catch(e){}})();`;

export const metadata: Metadata = {
  title: "Soma — Personal Recipe Library",
  description: "Save, organize, find, and cook recipes from Markdown.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <a className="skip-link" href="#content">
          Skip to content
        </a>
        <header className="site-header">
          <div className="site-header-inner">
            <Link className="brand" href="/">
              <svg viewBox="0 0 32 32" width="30" height="30" fill="none" stroke="currentColor" aria-hidden="true">
                <path d="M16 2l12 14-12 14L4 16z" strokeWidth="1.5" />
                <path d="M16 2l5 14-5 14-5-14zM4 16h24" opacity=".55" />
              </svg>
              <span className="brand-name">
                Soma
                <small>Recipe library</small>
              </span>
            </Link>
            <SiteNav />
          </div>
        </header>
        <main id="content">{children}</main>
      </body>
    </html>
  );
}
