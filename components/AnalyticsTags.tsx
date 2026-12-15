"use client";

// The site's analytics loader. Shipsite keeps the owner's tags current in
// lib/site-config.json (key analyticsTags); this component renders nothing
// and, on the production build only, appends each configured tag to
// document.head with the vendor's ordinary bootstrap written as code. Every
// address below is one of the vendors the config names — no other script URL
// is ever created here.
//
// CSP: scripts/csp-script-hosts.mjs already derives the script-src allowlist
// (dist/__shipsite/csp.json) from the same config, including the configured
// Plausible host, and worker.mjs's withMeasurementHosts keeps the measurement
// families in the header beside it.
import { useEffect } from "react";
import { siteConfig, type AnalyticsTagsConfig } from "@/lib/site-config";

const PLAUSIBLE_DEFAULT_SRC = "https://plausible.io/js/script.js";

function appendScript(
  src: string,
  attrs: Record<string, string> = {},
  mode: "async" | "defer" = "async",
): HTMLScriptElement {
  const script = document.createElement("script");
  script.src = src;
  script[mode] = true;
  for (const [name, value] of Object.entries(attrs)) script.setAttribute(name, value);
  document.head.appendChild(script);
  return script;
}

export function AnalyticsTags(): null {
  useEffect(() => {
    // Previews and dev builds measure nothing.
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    const tags: AnalyticsTagsConfig | undefined = siteConfig.analyticsTags;
    if (!tags) return;
    const w = window as unknown as {
      dataLayer?: unknown[];
      gtag?: (...args: unknown[]) => void;
      clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
    };

    // Google Tag Manager.
    if (typeof tags.gtm === "string" && tags.gtm) {
      w.dataLayer = w.dataLayer || [];
      w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      appendScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(tags.gtm)}`);
    }

    // GA4.
    if (typeof tags.ga4 === "string" && tags.ga4) {
      w.dataLayer = w.dataLayer || [];
      w.gtag = function gtag(...args: unknown[]) { w.dataLayer?.push(args); };
      w.gtag("js", new Date());
      w.gtag("config", tags.ga4);
      appendScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tags.ga4)}`);
    }

    // Microsoft Clarity.
    if (typeof tags.clarity === "string" && tags.clarity) {
      if (!w.clarity) {
        const queue: unknown[] = [];
        const clarity = ((...args: unknown[]) => {
          queue.push(args);
        }) as ((...args: unknown[]) => void) & { q: unknown[] };
        clarity.q = queue;
        w.clarity = clarity;
      }
      appendScript(`https://www.clarity.ms/tag/${encodeURIComponent(tags.clarity)}`);
    }

    // Cloudflare Web Analytics.
    if (typeof tags.cloudflare === "string" && tags.cloudflare) {
      appendScript(
        "https://static.cloudflareinsights.com/beacon.min.js",
        { "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }) },
        "defer",
      );
    }

    // Plausible: the script address is read from the config, never written.
    const plausible = tags.plausible;
    const src = typeof plausible === "string" ? PLAUSIBLE_DEFAULT_SRC : plausible?.src;
    const domain = typeof plausible === "string" ? plausible : plausible?.domain;
    if (src && domain) {
      appendScript(src, { "data-domain": domain }, "defer");
    }
  }, []);
  return null;
}
