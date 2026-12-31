import type { Copy } from "../copy/en";
import { links, minMac, minWin } from "./links";
import { release } from "./release";

const root = "https://imbo.dev/", org = { "@id": `${root}#organization` }, site = { "@id": `${root}#website` };
const lang = (t: Copy) => (t.lang === "en" ? "en" : "zh");
const maker = { "@type": "Organization", ...org, name: "Imbo", url: root, logo: `${root}icon-512.png`, email: links.support, sameAs: [links.github] };
const graph = (...nodes: object[]) => ({ "@context": "https://schema.org", "@graph": nodes });

export interface Meta { title: string; description: string; path: string }
const page = (t: Copy, m: Meta, about?: object) => ({ "@type": "WebPage", "@id": `https://imbo.dev${m.path}#webpage`, url: `https://imbo.dev${m.path}`, name: m.title, description: m.description, inLanguage: lang(t), isPartOf: site, ...(about && { about }) });
/** 首页下面那一层的页：面包屑就两级，名字和页脚里写的一样 */
const crumbs = (t: Copy, m: Meta, name: string) => ({ "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Imbo", item: `https://imbo.dev${t.path}` }, { "@type": "ListItem", position: 2, name, item: `https://imbo.dev${m.path}` }] });
/** 没有真实评价就不写评分 */
const software = (t: Copy) => ({
  "@type": "SoftwareApplication", "@id": `${root}#software`, name: "Imbo", url: root, description: t.meta.description, applicationCategory: "DeveloperApplication",
  operatingSystem: `macOS, Linux, iOS, Android${release.win ? ", Windows" : ""}`,
  softwareRequirements: `Mac app: Apple silicon, ${minMac.replaceAll("\u00a0", " ")}+. Windows preview (${release.win ? "app and CLI" : "CLI only"}): ${minWin.replaceAll("\u00a0", " ")}+ for Claude Code and Codex`,
  downloadUrl: `${root}download`, publisher: org,
  isAccessibleForFree: true, offers: { "@type": "Offer", price: "0", priceCurrency: "USD", url: `${root}#pricing` },
});

export const home = (t: Copy): object => graph(
  maker,
  { "@type": "WebSite", ...site, name: "Imbo", alternateName: "imbo.dev", url: root, inLanguage: ["en", "zh"], publisher: org },
  page(t, { ...t.meta, path: t.path }, { "@id": `${root}#software` }),
  software(t),
);
export const download = (t: Copy, m: Meta): object => graph(maker, page(t, m, { "@id": `${root}#software` }), software(t), crumbs(t, m, t.end.foot.get));
/** 接入说明。updated 是正文最后一次真改的日子，页面上也写着 */
export const guide = (t: Copy, m: Meta, headline: string, updated: string): object => graph(
  maker, page(t, m),
  { "@type": "TechArticle", headline, description: m.description, url: `https://imbo.dev${m.path}`, mainEntityOfPage: { "@id": `https://imbo.dev${m.path}#webpage` }, inLanguage: lang(t), dateModified: updated, image: `${root}og-${lang(t)}.png`, author: org, publisher: org },
  crumbs(t, m, t.end.foot.jobs),
);
