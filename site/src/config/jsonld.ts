import type { Copy } from "../copy/en";
import { links, price } from "./links";

const root = "https://imbo.dev/";
const plan = (name: string, usd: number, per?: "MON" | "ANN") => ({
  "@type": "Offer", name, url: `${root}#pricing`, price: String(usd), priceCurrency: "USD",
  ...(per && { priceSpecification: { "@type": "UnitPriceSpecification", price: String(usd), priceCurrency: "USD", referenceQuantity: { "@type": "QuantitativeValue", value: 1, unitCode: per } } }),
});

/** 首页的结构化数据。没有真实评价就不写评分 */
export const home = (t: Copy): object => ({
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", "@id": `${root}#organization`, name: "Imbo", url: root, logo: `${root}icon-512.png`, email: links.support, sameAs: [links.github] },
    { "@type": "WebSite", "@id": `${root}#website`, name: "Imbo", alternateName: "imbo.dev", url: root, inLanguage: ["en", "zh"], publisher: { "@id": `${root}#organization` } },
    { "@type": "WebPage", "@id": `https://imbo.dev${t.path}#webpage`, url: `https://imbo.dev${t.path}`, name: t.meta.title, description: t.meta.description, inLanguage: t.lang === "en" ? "en" : "zh", isPartOf: { "@id": `${root}#website` }, about: { "@id": `${root}#software` } },
    {
      "@type": "SoftwareApplication", "@id": `${root}#software`, name: "Imbo", url: root, description: t.meta.description, applicationCategory: "DeveloperApplication", operatingSystem: "macOS, Linux, iOS, Android",
      license: links.license, publisher: { "@id": `${root}#organization` },
      offers: [plan(t.price.plans[0]!.tab, price.month, "MON"), plan(t.price.plans[1]!.tab, price.year, "ANN"), plan(t.price.plans[2]!.tab, 0)],
    },
  ],
});
