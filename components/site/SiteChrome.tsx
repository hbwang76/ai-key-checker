"use client";

import { usePathname } from "next/navigation";

import { SiteEvents } from "@/components/SiteEvents";
import { uiStringsFor } from "@/lib/ui-strings";
import type { Route, SiteConfig } from "@/lib/site-config";

// The site's chrome. SiteHeader is a client component: usePathname drives
// aria-current, so a page may pass currentPath but never has to. Every page
// renders both header and footer. The platform paints nothing here — bar,
// nav, footer and smallprint are styled in the site's recipe sheet
// (components/native/recipe-styles.ts).

const FALLBACK_NAV: { label: string; href: string }[] = [
  { label: "Normalizer", href: "/" },
  { label: "Contact", href: "/contact/" },
];

function navOf(config: SiteConfig): { label: string; href: string }[] {
  return config.nav && config.nav.length > 0 ? config.nav : FALLBACK_NAV;
}

function brandName(config: SiteConfig): string {
  return config.brandName || "Audio Normalizer Online";
}

function stripTrailingSlash(path: string): string {
  const p = (path || "/").trim();
  return p.length > 1 ? p.replace(/\/+$/, "") : p;
}

export function SiteHeader({
  config,
  currentPath,
  route,
}: {
  config: SiteConfig;
  currentPath?: string;
  route?: Route;
}) {
  const ui = uiStringsFor(config.language ?? "en");
  const nav = navOf(config);
  const pathname = usePathname();
  const current = stripTrailingSlash(pathname ?? currentPath ?? route?.path ?? "");
  return (
    <header className="site-header">
      <a className="skip-link" href="#main">
        {ui.skipToContent}
      </a>
      <div className="chrome-bar">
        <a className="brand" href="/" aria-label={`${brandName(config)} — home`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={config.brandLogo ?? undefined} alt="" width={30} height={30} className="brand-mark" />
          <span className="brand-name">
            Audio Normalizer<span className="brand-tail"> Online</span>
          </span>
        </a>
        <nav className="chrome-nav" aria-label={ui.navLabel}>
          {nav.map((item) => (
            <a
              key={item.href}
              href={item.href}
              aria-current={stripTrailingSlash(item.href) === current ? "page" : undefined}
            >
              {item.label}
            </a>
          ))}
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  const groups = config.footerGroups ?? [];
  return (
    <footer className="site-footer">
      <div className="chrome-foot">
        <div className="foot-groups">
          {groups.map((group) => (
            <div className="foot-group" key={group.title}>
              <p className="foot-title">{group.title}</p>
              {group.links.map((link) => (
                <a key={link.href} href={link.href}>
                  {link.label}
                </a>
              ))}
            </div>
          ))}
        </div>
        <p className="foot-note">{config.footerNote}</p>
      </div>
      <SiteEvents />
    </footer>
  );
}
