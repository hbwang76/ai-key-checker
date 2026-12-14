import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { LegalDoc } from "@/components/site/LegalDoc";
import type { NativeRouteProps } from "@/components/native/registry";

// Terms of use: the same document layout as privacy — a reading column with a
// page index, ending at the tool. The page index mirrors the section order.

export default function TermsPage({ route, content, config }: NativeRouteProps) {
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
