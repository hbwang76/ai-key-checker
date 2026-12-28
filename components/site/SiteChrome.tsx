"use client";

import { usePathname } from "next/navigation";

import { SiteEvents } from "@/components/SiteEvents";
import { uiStringsFor } from "@/lib/ui-strings";
import type { Route, SiteConfig } from "@/lib/site-config";

// The site's chrome. Header: brand mark + name on the left, the tool link and
// the Guides pages grouped close together, the "Normalize now" action on the
// far right; on a phone the same links fold into a details menu. The footer
// carries every page of the site in the config's groups, the brand line and
// the smallprint. All words come from lib/ui-strings; the look lives in
// app/globals.css (the chrome classes) and the recipe sheet.

const FALLBACK_NAV: { label: string; href: string }[] = [
  { label: "Normalize Audio", href: "/" },
];

function navOf(config: SiteConfig): { label: string; href: string }[] {
  return config.nav && config.nav.length > 0 ? config.nav : FALLBACK_NAV;
}

function guidesOf(config: SiteConfig): { label: string; href: string }[] {
  return (config.navGroups ?? []).flatMap((group) => group.items ?? []);
}

function brandName(config: SiteConfig): string {
  return config.brandName || "Audio Normalization Online";
}

function stripSlash(path: string): string {
  const trimmed = (path || "/").trim();
  return trimmed.length > 1 ? trimmed.replace(/\/+$/, "") : trimmed;
}

function NavLink({ item, current }: { item: { label: string; href: string }; current: string }) {
  const here = stripSlash(item.href) === current;
  return (
    <a href={item.href} aria-current={here ? "page" : undefined}>
      {item.label}
    </a>
  );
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
  const pathname = usePathname();
  const current = stripSlash(pathname ?? currentPath ?? route?.path ?? "");
  const nav = [...navOf(config), ...guidesOf(config)];
  // The design's navigation model: the header carries the first four working
  // destinations inline; every other page stays one press away in the menu.
  const inlineNav = nav.slice(0, 4);
  return (
    <header className="site-header">
      <a className="skip-link" href="#main">
        {ui.skipToContent}
      </a>
      <div className="chrome-bar">
        <a className="brand" href="/" aria-label={`${brandName(config)} — home`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="brand-mark" src={config.brandLogo ?? undefined} alt="" width={30} height={30} />
          <span className="brand-name">{brandName(config)}</span>
        </a>
        <nav className="chrome-nav" aria-label={ui.navLabel}>
          {inlineNav.map((item) => (
            <NavLink key={item.href} item={item} current={current} />
          ))}
        </nav>
        <div className="chrome-end">
          <details className="chrome-menu">
            <summary className="chrome-menu-btn" aria-label={ui.menuLabel}>
              {ui.menuLabel}
            </summary>
            <div className="chrome-menu-sheet">
              {nav.map((item) => (
                <NavLink key={item.href} item={item} current={current} />
              ))}
            </div>
          </details>
          <a className="chrome-cta" href="/#tool">
            {ui.chromeCta}
          </a>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  const groups = config.footerGroups ?? [];
  return (
    <footer className="site-footer">
      <div className="chrome-foot">
        <div className="foot-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="brand-mark" src={config.brandLogo ?? undefined} alt="" width={26} height={26} />
          <span className="brand-name">{brandName(config)}</span>
        </div>
        <div className="foot-groups">
          {groups.map((group) => (
            <nav className="foot-group" aria-label={group.title} key={group.title}>
              <p className="foot-title">{group.title}</p>
              {group.links.map((link) => (
                <a key={link.href} href={link.href}>
                  {link.label}
                </a>
              ))}
            </nav>
          ))}
        </div>
        <p className="foot-note">{config.footerNote}</p>
      </div>
      <SiteEvents />
    </footer>
  );
}
