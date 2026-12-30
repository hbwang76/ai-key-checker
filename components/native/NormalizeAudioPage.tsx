import { RenderSections, ClosingBand } from "@/components/native/PageSections";
import { renderInlineLinks } from "@/components/site/Faq";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import type { NativeRouteProps } from "@/components/native/registry";
import { uiStringsFor } from "@/lib/ui-strings";

// Normalize audio: the practical how-to companion to the loudness
// normalization guide. It carries no tool of its own — its frozen copy walks
// the reader through the four moves in the home page's normalizer and links
// there ("open the tool"), so the page stays a guide and hands the reader to
// the tool where they are ready to try. Sections render in content order with
// the shared card layouts, the FAQ answers what remains, and the page ends on
// the frozen call to action back at the tool.

export default function NormalizeAudioPage({ route, content, config }: NativeRouteProps) {
  const ui = uiStringsFor(config.language ?? "en");
  const ctas = content.ctas ?? [];
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main" className="site-main">
        <div className="page-blocks">
          <section className="hero" id="tool">
            <h1>{content.h1}</h1>
            <p className="hero-intro">{renderInlineLinks(content.heroText)}</p>
          </section>
          <RenderSections sections={content.sections} faq={content.faq} verbLabel={ui.primaryReady} selfPath={route.path} />
          {ctas.length > 0 ? (
            <ClosingBand
              actionLabel={ctas[0].label}
              actionHref={ctas[0].href}
              quietCtas={ctas.slice(1)}
            />
          ) : null}
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
