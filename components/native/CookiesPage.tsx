import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { LegalDoc } from "@/components/site/LegalDoc";
import type { NativeRouteProps } from "@/components/native/registry";

// Cookie policy: the same document layout as the other legal pages. The page
// index follows the document sections.

export default function CookiesPage({ route, content, config }: NativeRouteProps) {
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
