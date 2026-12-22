import { renderInlineLinks } from "@/components/site/Faq";
import { NormalizerTool } from "@/components/native/NormalizerTool";
import { RenderSections } from "@/components/native/PageSections";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import type { NativeRouteProps } from "@/components/native/registry";
import { uiStringsFor } from "@/lib/ui-strings";

// Home: the tool is the first screen — one display line, the graphite panel,
// the lede under it — and the sections below answer the visitor's questions
// in the frozen order (how it works, method, limits), then the FAQ, then one
// action back to the tool.

function formatUpdated(value: string, locale: string): string {
  return new Date(value).toLocaleDateString(locale === "zh" ? "zh-CN" : "en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export default function HomePage({ route, content, config }: NativeRouteProps) {
  const ui = uiStringsFor(config.language ?? "en");
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main" className="site-main">
        <div className="page-blocks">
          <section className="hero" id="tool">
                        <h1 className="hero-h1">{content.h1}</h1>
            <p className="hero-intro">{ui.homeToolHint}</p>
            <p className="hero-display">{ui.homeDisplayLine}</p>
            <NormalizerTool ui={ui} />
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
          <RenderSections sections={content.sections} faq={content.faq} verbLabel={ui.primaryReady} />
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
