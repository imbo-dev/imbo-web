import { slugs } from "../config/guide";
import { day, front } from "../lib/guide";
import * as en from "../docs/jobs.en.md";
import * as zh from "../docs/jobs.zh.md";

/** 有正文日期的页才写 lastmod，写的是正文最后一次真改的日子，不拿构建时间充数 */
const pages: [path: string, updated?: string][] = [
  ["/"], ["/zh/"], ["/download"], ["/zh/download"],
  ...(["en", "zh"] as const).flatMap((lang) => { const root = lang === "en" ? "/docs/" : "/zh/docs/"; return [[root] as [string], ...slugs.map((s): [string, string] => [root + s, day(front(s, lang).updated)])]; }),
  ["/docs/jobs", day(en.frontmatter.updated)], ["/zh/docs/jobs", day(zh.frontmatter.updated)], ["/privacy"], ["/terms"],
];
export const GET = () => new Response(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map(([path, updated]) => `  <url>\n    <loc>https://imbo.dev${path}</loc>${updated ? `\n    <lastmod>${updated}</lastmod>` : ""}\n  </url>`).join("\n")}
</urlset>
`, { headers: { "content-type": "application/xml; charset=utf-8" } });
