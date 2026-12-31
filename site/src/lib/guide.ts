/** 使用指南：取一页的正文，把 Markdown 编好的 HTML 摆成页面要的样子。构建时用，不进浏览器 */
import { slugs } from "../config/guide";
import { anchors, blocks, gaps, nest, tables, type Guide } from "./doc";

export type Lang = "en" | "zh";
type Words = { play: string; copy: string; copied: string };
/** nav 是目录里的短名字 */
export interface Front { title: string; nav: string; tab: string; description: string; updated: string }

const pages = import.meta.glob<Guide>("../docs/guide/*.md", { eager: true });
/** 截图：<名字>-<语言>.webp，暗色的多一个 -dark；同名的 .avif 小一些，.mp4 是录像，图就当它的封面 */
const webp = import.meta.glob<ImageMetadata>("../assets/guide/*.webp", { eager: true, import: "default" });
const avif = import.meta.glob<string>("../assets/guide/*.avif", { eager: true, import: "default", query: "?url" });
const film = import.meta.glob<string>("../assets/guide/*.mp4", { eager: true, import: "default", query: "?url" });

export function page(slug: string, lang: Lang): Guide {
  const md = pages[`../docs/guide/${slug}.${lang}.md`];
  if (!md) throw new Error(`使用指南缺一页：${slug}.${lang}.md`);
  return md;
}
export const front = (slug: string, lang: Lang): Front => page(slug, lang).frontmatter as Front;
export const around = (slug: string) => { const i = slugs.indexOf(slug); return { prev: slugs[i - 1], next: slugs[i + 1] }; };
export const day = (updated: string): string => new Date(updated).toISOString().slice(0, 10);

/** ![替代文字](shot:名字 "图注")。连着写在一段里的几张排成一行 */
function shot(img: string, lang: Lang, play: string): string {
  const get = (k: string) => img.match(new RegExp(`\\b${k}="([^"]*)"`))?.[1] ?? "", name = get("src").slice(5), alt = get("alt"), note = get("title");
  const at = (dark: string, ext: string) => `../assets/guide/${name}-${lang}${dark}.${ext}`, light = webp[at("", "webp")], dark = webp[at("-dark", "webp")];
  if (!light || !dark) throw new Error(`使用指南缺图：${name}-${lang}`);
  const sources = [[avif[at("-dark", "avif")], ' media="(prefers-color-scheme: dark)" type="image/avif"'], [dark.src, ' media="(prefers-color-scheme: dark)"'], [avif[at("", "avif")], ' type="image/avif"']].filter(([src]) => src).map(([src, more]) => `<source${more} srcset="${src}">`).join("");
  const pic = `<picture>${sources}<img src="${light.src}" width="${light.width}" height="${light.height}" alt="${alt}" loading="lazy" decoding="async"></picture>`;
  const day = film[at("", "mp4")], night = film[at("-dark", "mp4")] ?? day;
  const body = day ? `<a class="shot-v focus-ring" href="${day}" data-film="${day}" data-night="${night}" aria-label="${play}${lang === "zh" ? "：" : ": "}${alt}">${pic}<span class="shot-p" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.6v12.8c0 .9 1 1.5 1.8 1l10-6.4c.7-.5.7-1.5 0-2l-10-6.4C9 4.1 8 4.7 8 5.6Z"/></svg></span></a>` : pic;
  // 整窗的占满正文宽，裁出来的一小块按原大小放，不拉大
  const phone = light.height > light.width * 1.4;
  return `<figure class="shot${phone ? " is-phone" : ""}"${phone || light.width >= 1600 ? "" : ` style="max-width: ${Math.round(light.width * 0.55)}px"`}><div class="shot-b">${body}</div>${note && `<figcaption>${note}</figcaption>`}</figure>`;
}
const icon = import.meta.glob<string>("../brand/icons/{copy,check}.svg", { query: "?raw", import: "default", eager: true });
const svg = (name: string) => `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icon[`../brand/icons/${name}.svg`]!.replace(/^[\s\S]*?<svg[\s\S]*?>|<\/svg>\s*$/g, "").replace(/\s+/g, " ").trim()}</svg>`;
/** 每块代码右上角的复制键，点了由 top.ts 复制 */
const keys = (html: string, c: Words): string => html.replace(/(<div class="code[^>]*>)([\s\S]*?<pre\b[^>]*>([\s\S]*?)<\/pre>)/g, (_, open: string, rest: string, code: string) => `${open}<button class="doc-k focus-ring" type="button" aria-label="${c.copy}" data-copy="${code.replace(/<[^>]+>/g, "").trimEnd().replaceAll('"', "&quot;")}" data-done="${c.copied}">${svg("copy")}${svg("check")}</button>${rest}`);
const shots = (html: string, lang: Lang, play: string): string => html.replace(/<p>((?:\s*<img\b[^>]*\bsrc="shot:[^>]*>\s*)+)<\/p>/g, (_, row: string) => {
  const all = row.match(/<img\b[^>]*>/g)!.map((x) => shot(x, lang, play));
  return all.length > 1 ? `<div class="shots">${all.join("")}</div>` : all[0]!;
});

/** 锚点都照英文那份，去掉开头的步骤号 */
export async function read(slug: string, lang: Lang, c: Words): Promise<{ lede: string; body: string }> {
  const md = page(slug, lang), heads = (g: Guide) => g.getHeadings().filter((h) => h.depth === 2 || h.depth === 3), own = heads(md), base = heads(page(slug, "en"));
  if (own.map((h) => h.depth).join() !== base.map((h) => h.depth).join()) throw new Error(`使用指南 ${slug} 中英两份的标题对不上：英文 ${base.length} 个，中文 ${own.length} 个`);
  const html = await md.compiledContent(), at = html.search(/<h2\b/), lede = html.slice(0, at).match(/<p>([\s\S]*?)<\/p>/)?.[1]?.replace(/<[^>]+>/g, "") ?? "";
  const rest = shots(html.slice(at), lang, c.play), spaced = lang === "zh" ? gaps(rest) : rest;
  const body = keys(nest(tables(blocks(anchors(spaced, base.map((h) => h.slug.replace(/^\d+-/, ""))), ""))), c);
  // 「1. 下载」里的步骤号单独摆，读屏照样念
  return { lede, body: body.replace(/(<h2\b[^>]*><a\b[^>]*>)(\d+)\.\s*/g, '$1<span class="step">$2<span class="sr">. </span></span>') };
}
