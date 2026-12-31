/** 接入说明：把 Markdown 编好的 HTML 摆成页面要的样子。构建时用，不进浏览器。
    第一个 ## 之前是开场：一段导语，然后一句话配一段 JSON，先是派出去的，再是拿回来的。
    连着的 sh、js、python 三块是同一件事的三种写法，合成一块可以切换的；单独的 sh 是命令，json 和 text 是它回的 */
import type { MarkdownInstance } from "astro";

export type Guide = Pick<MarkdownInstance<Record<string, any>>, "frontmatter" | "rawContent" | "compiledContent" | "getHeadings">;
export interface Front { title: string; tab: string; description: string; updated: string }
export interface Head { id: string; text: string; sub: Head[] }
/** 开场里的一句：说了什么，配哪段代码 */
export interface Turn { say: string; code: string }

const PRE = /<pre\b[\s\S]*?<\/pre>/g;
const RUN = ["sh", "js", "python"], TAB = ["curl", "Node", "Python"];
const attr = (pre: string, name: string): string => pre.match(new RegExp(`data-${name}="([^"]*)"`))?.[1] ?? "";
const plain = (html: string): string => html.replace(/<[^>]+>/g, "").replace(/&(amp|lt|gt);/g, (_, n: "amp" | "lt" | "gt") => ({ amp: "&", lt: "<", gt: ">" })[n]);

/** 气泡里的代码放不下就折行。折下来的跟着那一行的缩进，再往里两格：--i 是那一行缩了几格，一行一块，换行符就不要了 */
const hang = (pre: string): string => pre.split("\n").map((l) => l.replace('<span class="line"', `$& style="--i: ${plain(l).search(/\S|$/)}"`)).join("");

function open(html: string): { lede: string; turns: Turn[]; rest: string } {
  const at = html.search(/<h2\b/), head = html.slice(0, at);
  const [lede = "", ...says] = [...head.matchAll(/<p>([\s\S]*?)<\/p>/g)].map((m) => m[1]!);
  return { lede: plain(lede), turns: (head.match(PRE) ?? []).map((pre, i) => ({ say: says[i] ?? "", code: box(hang(pre), i === 0, " is-tail") })), rest: html.slice(at) };
}

/** 中英文之间的空，做法和 T.astro 一样：加在前一个字的右边，折行以后下一行不往里缩；中间只隔着行内标签的也算挨着。
    源文件里中文段落折了行的，先把换行去掉，不然浏览器会当成一个空格。
    一段的最后三个字连着换行，末行就不会只剩一个字 */
export function gaps(html: string): string {
  const parts = html.split(/(<pre\b[\s\S]*?<\/pre>|<code\b[\s\S]*?<\/code>|<[^>]+>)/).map((p, i) => (i % 2 ? p : p.replace(/(?<=[\u3000-\u9fff\uff00-\uffef])\n|\n(?=[\u3000-\u9fff\uff00-\uffef])/g, "")));
  const next = (i: number): string => {
    for (let k = i + 1; k < parts.length; k++) {
      if (k % 2 && !/^<\/?(a|strong|em)\b/.test(parts[k]!)) return "";
      if (k % 2 === 0 && parts[k]) return parts[k]![0]!;
    }
    return "";
  };
  return parts.map((p, i) => {
    if (i % 2 || !p) return p;
    const n = next(i);
    return (p + n).replace(/[\u4e00-\u9fff](?=[A-Za-z0-9])|[A-Za-z0-9](?=[\u4e00-\u9fff])/g, '<span class="g">$&</span>').slice(0, n ? -1 : undefined);
  }).join("").replace(/[\u4e00-\u9fff]{3}[，。；：？！）」]*(?=<\/(?:p|li|td)>)/g, '<span class="w">$&</span>');
}

/** 标题整个是一条指到它自己的链接 */
export function anchors(html: string, ids: string[]): string {
  let i = 0;
  return html.replace(/<h([23])\b[^>]*>([\s\S]*?)<\/h\1>/g, (_, n: string, text: string) => { const id = ids[i++]!; return `<h${n} id="${id}"><a class="focus-ring" href="#${id}">${text}<span class="doc-hash" aria-hidden="true">#</span></a></h${n}>`; });
}

/** 墨黑的是要跑的，白的是它回的。墨黑那种两种主题下都用深色的一套颜色 */
export const box = (inner: string, ink: boolean, more = ""): string => `<div class="code${ink ? " is-ink" : ""}${more}"${ink ? ' data-theme="dark"' : ""} data-box>${inner}</div>`;
/** 三种写法都在 HTML 里，露哪一种看 html 的 data-code；没有脚本时没有这个属性，三种依次都露 */
function group(pres: string[], id: string, label: string): string {
  const tabs = RUN.map((l, i) => `<button class="focus-ring" type="button" role="tab" id="${id}-${l}" aria-controls="${id}-${l}-p" data-tab="${l}" aria-selected="${!i}" tabindex="${i ? -1 : 0}">${TAB[i]}</button>`).join("");
  const panels = RUN.map((l, i) => `<div role="tabpanel" id="${id}-${l}-p" aria-labelledby="${id}-${l}" data-lang="${l}"><p class="code-n" data-as="${TAB[i]}">${attr(pres[i]!, "name")}</p>${pres[i]}</div>`).join("");
  return box(`<div class="code-h" data-bar><div class="code-t" role="tablist" aria-label="${label}">${tabs}</div></div>${panels}`, true, " is-group");
}
export function blocks(html: string, label: string): string {
  let n = 0;
  return html.replace(/(?:<pre\b[\s\S]*?<\/pre>\s*)+/g, (run) => {
    const pres = run.match(PRE)!, out: string[] = [];
    for (let i = 0; i < pres.length; i++) {
      if (RUN.every((l, k) => pres[i + k] && attr(pres[i + k]!, "language") === l)) { out.push(group(pres.slice(i, i + 3), `code${++n}`, label)); i += 2; }
      else { const pre = pres[i]!, name = attr(pre, "name"); out.push(box((name && `<p class="code-n">${name}</p>`) + pre, [...RUN, "powershell"].includes(attr(pre, "language")))); }
    }
    return out.join("");
  });
}

/** 窄屏上表格一行排成一块，display 一改，有的浏览器就不当它是表格了，所以把角色写明 */
const ROLE = { table: 'role="table"', thead: 'role="rowgroup"', tbody: 'role="rowgroup"', tr: 'role="row"', th: 'role="columnheader" scope="col"', td: 'role="cell"' };
export const tables = (html: string): string => html.replace(/<(table|thead|tbody|tr|th|td)\b/g, (_, t: keyof typeof ROLE) => `<${t} ${ROLE[t]}`);

/** 每个 ## 一节，里面每个 ### 一小节。目录和搜索按 data-sec 认位置 */
export function nest(html: string): string {
  const id = (s: string) => s.match(/id="([^"]+)"/)![1];
  return html.split(/(?=<h2\b)/).map((s) => { const [top, ...subs] = s.split(/(?=<h3\b)/); return `<section data-sec="${id(s)}">${top}${subs.map((x) => `<div data-sec="${id(x)}">${x}</div>`).join("")}</section>`; }).join("");
}

/** en 是英文那份：锚点都照它的，两种语言的同一节，网址只差一个 /zh */
export async function read(md: Guide, en: Guide, label: string): Promise<{ lede: string; turns: Turn[]; body: string; toc: Head[] }> {
  const heads = (g: Guide) => g.getHeadings().filter((h) => h.depth === 2 || h.depth === 3), own = heads(md), base = heads(en);
  if (own.map((h) => h.depth).join() !== base.map((h) => h.depth).join()) throw new Error(`接入说明中英两份的标题对不上：英文 ${base.length} 个，中文 ${own.length} 个`);
  const toc: Head[] = [];
  own.forEach((h, i) => (h.depth === 2 ? toc : toc.at(-1)!.sub).push({ id: base[i]!.slug, text: h.text, sub: [] }));
  const html = await md.compiledContent(), { lede, turns, rest } = open(md === en ? html : gaps(html));
  return { lede, turns, toc, body: nest(tables(blocks(anchors(rest, base.map((h) => h.slug)), label))) };
}

/** 纯文本版：正文原样，前面补上标题，最后写网页在哪 */
export const text = (md: Guide, web: string): Response => new Response(`# ${md.frontmatter.title}\n\n${md.rawContent().trim()}\n\n${web}\n`, { headers: { "content-type": "text/markdown; charset=utf-8" } });
