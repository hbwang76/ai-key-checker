import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { LegalDoc } from "@/components/site/LegalDoc";
import type { NativeRouteProps } from "@/components/native/registry";

// About: the same document family as the legal pages — a reading column
// beside an on-page index — ending in the page's own call to action, which
// leads to the tool. LegalDoc renders the frozen copy unchanged; when the
// page carries ctas, they replace the default back-to-tool link.

export default function AboutPage({ route, content, config }: NativeRouteProps) {
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main" className="site-main">
        <div className="page-blocks">
          <header className="page-head">
            <h1>{content.h1}</h1>
          </header>
          <LegalDoc
            config={config}
            sections={content.sections}
            heroText={content.heroText}
            ctas={content.ctas}
          />
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
