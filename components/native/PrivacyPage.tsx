import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { LegalDoc } from "@/components/site/LegalDoc";
import type { NativeRouteProps } from "@/components/native/registry";

// Privacy: a document page. The visitor comes to check what happens to their
// files before using the tool, so the short answer is the first thing on the
// page and the sections follow in the approved order. The reading column
// keeps the document style of the other legal pages.

export default function PrivacyPage({ route, content, config }: NativeRouteProps) {
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main" className="site-main">
        <div className="page-blocks">
          <header className="page-head">
            <h1>{content.h1}</h1>
          </header>
          <LegalDoc config={config} sections={content.sections} heroText={content.heroText} />
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
