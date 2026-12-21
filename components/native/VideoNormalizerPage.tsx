import { VideoNormalizerTool } from "@/components/native/VideoNormalizerTool";
import { RenderSections } from "@/components/native/PageSections";
import { renderInlineLinks } from "@/components/site/Faq";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import type { NativeRouteProps } from "@/components/native/registry";
import { uiStringsFor } from "@/lib/ui-strings";

// Video audio normalizer: the tool is this page's first screen — the video
// dropzone, the loudness target and the export live in the one panel. The
// frozen copy frames it below (how the processing works, the formats, video
// versus audio), the FAQ answers what remains, and the page ends on the
// tool's own verb, back at the tool.

export default function VideoNormalizerPage({ route, content, config }: NativeRouteProps) {
  const ui = uiStringsFor(config.language ?? "en");
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main" className="site-main">
        <div className="page-blocks">
          <section className="hero" id="tool">
            <h1>{content.h1}</h1>
            <VideoNormalizerTool ui={ui} />
            <p className="hero-intro">{renderInlineLinks(content.heroText)}</p>
          </section>
          <RenderSections
            sections={content.sections}
            faq={content.faq}
            verbLabel={ui.videoPrimaryReady}
            ctas={content.ctas}
            selfPath={route.path}
          />
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
