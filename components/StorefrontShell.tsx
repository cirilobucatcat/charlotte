import { Suspense, type ReactNode } from "react";
import { ConceptNotice } from "@/components/ConceptNotice";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { MobileTabBar } from "@/components/MobileTabBar";
import { SearchProvider } from "@/components/SearchDialog";
import { CartProvider } from "@/lib/cart";
import { getCatalogue } from "@/lib/catalogue-data";
import { toSearchEntry } from "@/lib/search";

/**
 * The storefront's chrome: skip link, concept shop notice, Header, Footer, MobileTabBar and the providers for the Bag and search.
 * `app/(shop)/layout.tsx` wraps every storefront page in it, and the root `not-found.tsx`
 * uses it for URLs that match no route at all. Admin pages show none of it.
 */
export async function StorefrontShell({ children }: { children: ReactNode }) {
  // Only visible Products leave getCatalogue(), so search cannot learn of a Hidden one.
  const searchEntries = (await getCatalogue()).products.map(toSearchEntry);

  return (
    <CartProvider>
      <SearchProvider entries={searchEntries}>
        {/* 82px bottom padding below md keeps content clear of the fixed tab bar (and the footer uncovered). */}
        <div className="max-md:pb-[82px]">
          <a
            href="#main"
            className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-ink focus:px-5 focus:py-3 focus:text-xs focus:font-medium focus:tracking-[0.16em] focus:text-ground focus:uppercase"
          >
            Skip to content
          </a>
          <ConceptNotice />
          <Header />
          <main id="main">{children}</main>
          <Footer />
          {/* It reads the pathname, which a route with an unknown param (an Order's) has only at request time. */}
          <Suspense fallback={null}>
            <MobileTabBar />
          </Suspense>
        </div>
      </SearchProvider>
    </CartProvider>
  );
}
