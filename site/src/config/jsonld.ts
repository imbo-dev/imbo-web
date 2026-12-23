import type { Copy } from "../copy/en";
import { links, minMac } from "./links";

const root = "https://imbo.dev/";

/** 首页的结构化数据。没有真实评价就不写评分 */
export const home = (t: Copy): object => ({
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", "@id": `${root}#organization`, name: "Imbo", url: root, logo: `${root}icon-512.png`, email: links.support, sameAs: [links.github] },
    { "@type": "WebSite", "@id": `${root}#website`, name: "Imbo", alternateName: "imbo.dev", url: root, inLanguage: ["en", "zh"], publisher: { "@id": `${root}#organization` } },
    { "@type": "WebPage", "@id": `https://imbo.dev${t.path}#webpage`, url: `https://imbo.dev${t.path}`, name: t.meta.title, description: t.meta.description, inLanguage: t.lang === "en" ? "en" : "zh", isPartOf: { "@id": `${root}#website` }, about: { "@id": `${root}#software` } },
    {
      "@type": "SoftwareApplication", "@id": `${root}#software`, name: "Imbo", url: root, description: t.meta.description, applicationCategory: "DeveloperApplication", operatingSystem: "macOS, Linux, iOS, Android", softwareRequirements: `Desktop app: a Mac with Apple silicon, ${minMac.replace("\u00a0", " ")} or later`,
      publisher: { "@id": `${root}#organization` },
      isAccessibleForFree: true, offers: { "@type": "Offer", price: "0", priceCurrency: "USD", url: `${root}#pricing` },
    },
  ],
});
