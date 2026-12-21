import { JoinAudioTool } from "@/components/native/JoinAudioTool";
import { RenderSections } from "@/components/native/PageSections";
import { renderInlineLinks } from "@/components/site/Faq";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import type { NativeRouteProps } from "@/components/native/registry";
import { uiStringsFor } from "@/lib/ui-strings";

// Join audio: the joiner is this page's tool and its first screen — the
// order list, the crossfade and the export live in the one panel. The frozen
// copy frames it below (steps, crossfade, formats, limits), the FAQ answers
// what remains, and the page ends on the tool's own verb, back at the tool.

export default function JoinAudioPage({ route, content, config }: NativeRouteProps) {
  const ui = uiStringsFor(config.language ?? "en");
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main" className="site-main">
        <div className="page-blocks">
          <section className="hero" id="tool">
            <h1>{content.h1}</h1>
            <JoinAudioTool ui={ui} />
            <p className="hero-intro">{renderInlineLinks(content.heroText)}</p>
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
