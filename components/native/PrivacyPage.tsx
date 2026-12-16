import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { LegalDoc } from "@/components/site/LegalDoc";
import type { NativeRouteProps } from "@/components/native/registry";

// Privacy: a document page. The visitor comes to check what happens to their
// files before using the tool, so the short answer is the first thing on the
// page and the sections follow in the approved order. The reading column
// keeps the document style of the other legal pages.

function formatUpdated(value: string, locale: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(locale === "zh" ? "zh-CN" : locale, { year: "numeric", month: "long", day: "numeric" });
}

export default function PrivacyPage({ route, content, config }: NativeRouteProps) {
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main" className="site-main">
        <div className="page-blocks">
          <header className="page-head">
            <h1>{content.h1}</h1>
            {content.lastUpdated ? (
              <p className="page-updated">
                Last updated{" "}
                <time dateTime={content.lastUpdated}>{formatUpdated(content.lastUpdated, config.language ?? "en")}</time>
              </p>
            ) : null}
          </header>
          <LegalDoc config={config} sections={content.sections} heroText={content.heroText} />
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
