import { JoinAudioTool } from "@/components/native/JoinAudioTool";
import { RenderSections } from "@/components/native/PageSections";
import { renderInlineLinks } from "@/components/site/Faq";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import type { NativeRouteProps } from "@/components/native/registry";
import { uiStringsFor } from "@/lib/ui-strings";
import { absoluteSiteUrl } from "@/lib/site-config";

// Join audio: the joiner is this page's tool and its first screen — the
// order list, the crossfade and the export live in the one panel. The frozen
// copy frames it below (steps, crossfade, formats, limits), the FAQ answers
// what remains, and the page ends on the tool's own verb, back at the tool.

function formatUpdated(value: string, locale: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(locale === "zh" ? "zh-CN" : locale, { year: "numeric", month: "long", day: "numeric" });
}

export default function JoinAudioPage({ route, content, config }: NativeRouteProps) {
  const ui = uiStringsFor(config.language ?? "en");
  const canonical = absoluteSiteUrl(route.path);
  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: content.h1,
    url: canonical,
    ...(content.lastUpdated ? { dateModified: content.lastUpdated } : {}),
  });
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <SiteHeader config={config} route={route} />
      <main id="main" className="site-main">
        <div className="page-blocks">
          <section className="hero" id="tool">
            <h1>{content.h1}</h1>
            <JoinAudioTool ui={ui} />
            <p className="hero-intro">{renderInlineLinks(content.heroText)}</p>
            {content.lastUpdated ? (
              <p className="page-updated">
                Last updated{" "}
                <time dateTime={content.lastUpdated}>
                  {formatUpdated(content.lastUpdated, config.language ?? "en")}
                </time>
              </p>
            ) : null}
          </section>
          <RenderSections
            sections={content.sections}
            faq={content.faq}
            verbLabel={ui.joinPrimaryReady}
            ctas={content.ctas}
            selfPath={route.path}
          />
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
