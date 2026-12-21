import { renderInlineLinks } from "@/components/site/Faq";
import { NormalizerTool } from "@/components/native/NormalizerTool";
import { RenderSections } from "@/components/native/PageSections";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import type { NativeRouteProps } from "@/components/native/registry";
import { uiStringsFor } from "@/lib/ui-strings";

// Home: the tool is the first screen — the h1 is the display line, the teal
// instrument card sits under it, the lede below the card — and the sections
// below answer the visitor's questions in the frozen order (how it works in
// the main column with the measurement aside beside it, then the limits as a
// plain list), then the FAQ, then one action back to the tool.

export default function HomePage({ route, content, config }: NativeRouteProps) {
  const ui = uiStringsFor(config.language ?? "en");
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main" className="site-main">
        <div className="page-blocks">
          <section className="hero hero-tool" id="tool">
            <h1 className="hero-h1">{content.h1}</h1>
            <NormalizerTool ui={ui} />
            <div className="hero-intro">{renderInlineLinks(content.heroText)}</div>
          </section>
          <RenderSections
            sections={content.sections}
            faq={content.faq}
            verbLabel={ui.primaryReady}
            ctas={content.ctas}
            selfPath={route.path}
            stepsAside
            plainItems
          />
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
