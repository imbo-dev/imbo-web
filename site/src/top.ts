import { calm } from "./lib/clock";
import { put } from "./lib/put";

/** 导航栏：页首一整条，往下滚收成一颗，往上滚、鼠标移上去或者点它就展开。每一页都要 */
type At = "wide" | "small" | "open";
const top = document.querySelector<HTMLElement>("[data-top]")!, $ = (q: string) => top.querySelector<HTMLElement>(q)!;
const bar = $("[data-isle]"), here = $("[data-here]"), word = $("[data-here-t]"), toc = $("[data-toc]"), thumb = $("[data-thumb]"), lang = top.querySelector<HTMLElement>(".lang"), links = [...toc.querySelectorAll<HTMLAnchorElement>('a[href*="#"]')];
/** 目录的每一项管哪几节，顺序和文案里的一样 */
const parts = ["[data-desk], [data-chat]", "[data-index]", "[data-chan], [data-thread]", "[data-phone]", "[data-keys], [data-raw]", ".price", "[data-fin]"];
const phone = matchMedia("(max-width: 760px)"), sections = [...document.querySelectorAll<HTMLElement>("main > section")];
const FOLD: KeyframeAnimationOptions = { duration: 560, easing: "cubic-bezier(.3,1.12,.4,1)" }, SLIDE: KeyframeAnimationOptions = { duration: 420, easing: "cubic-bezier(.22,1,.36,1)" };
let at: At = "wide", now = -1, last = 0, up = 0, hover = false, inside = false, asked = false, ready = false;
/** 换节时正往外走的旧名字 */
let ghost: HTMLElement | undefined;
top.dataset.live = "";

/** 各个样子多宽。用到时才量，不拖慢首屏 */
function measure(): void {
  ready = true;
  const em = parseFloat(getComputedStyle(top).fontSize), side = toc.offsetWidth + (lang?.offsetWidth ?? 0);
  const set = (k: string, v: number) => top.style.setProperty(k, `${Math.ceil(v)}px`);
  set("--w-open", side + em * (1.45 + 5.426 + 0.9 + 0.72)); set("--h-open", em * 3 + toc.offsetHeight + 12);
  set("--w-small", now < 0 ? em * (phone.matches ? 3 : 3.467) : here.offsetWidth + em * ((phone.matches ? 0.766 : 1) + 1.467 + 0.62 + 0.36));
  set("--w-get", [...$(".top-get").children].reduce((w, e) => Math.max(w, (e as HTMLElement).offsetWidth), 0));
}
/** 凹槽放到当前那一项上 */
function seat(slide: boolean): void {
  const a = links[now]; if (!a) return;
  if (!slide) thumb.style.transition = "none";
  Object.assign(thumb.style, { width: `${a.offsetWidth}px`, height: `${a.offsetHeight}px`, translate: `${a.offsetLeft}px ${a.offsetTop}px` });
  if (!slide) { void thumb.offsetWidth; thumb.style.transition = ""; }
}

function go(next: At): void {
  if (next === at) return;
  if (!ready) measure();
  const was = at; at = next; top.dataset.at = next; here.setAttribute("aria-expanded", String(next !== "small"));
  links.forEach((a, i) => { a.style.transitionDelay = next === "open" ? `${Math.abs(i - Math.max(now, 0)) * 24}ms` : ""; }); seat(false);
  const a = links[now]; if (!a || calm.matches || phone.matches) return;
  // 小胶囊上的标签和目录里那一项是同一块凹槽：展开时它滑过去，收起时滑回来。两边都贴着胶囊右缘，按右缘算
  const from = toc.offsetWidth + (lang?.offsetWidth ?? 0) - here.offsetWidth, dx = from + here.offsetWidth / 2 - a.offsetLeft - a.offsetWidth / 2;
  if (next === "small") here.animate([{ translate: `${-dx}px 0` }, { translate: "0 0" }], FOLD);
  else if (was === "small") {
    thumb.animate([{ translate: `${from}px 0`, width: `${here.offsetWidth}px` }, { translate: `${a.offsetLeft}px 0`, width: `${a.offsetWidth}px` }], FOLD);
    a.animate([{ translate: `${dx}px 0` }, { translate: "0 0" }], FOLD);
  }
}

/** 看到哪一节了 */
function read(i: number): void {
  if (i === now) return;
  const was = now, w = here.offsetWidth, old = word.textContent; now = i;
  for (const a of here.getAnimations()) a.cancel(); ghost?.remove(); // 上一次换名字还没走完的话，量出来的宽度是错的
  links.forEach((a, k) => (k === i ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")));
  top.toggleAttribute("data-on", i >= 0); top.toggleAttribute("data-end", i === links.length - 1);
  if (i >= 0) word.textContent = links[i]!.textContent;
  measure(); seat(was >= 0);
  if (was < 0 || i < 0 || at !== "small" || calm.matches) return;
  // 名字像胶片一样过一格：旧的往一边出去，新的从另一边进来
  const d = i > was ? 1 : -1, g = ghost = document.createElement("span"); g.textContent = old; g.ariaHidden = "true";
  here.animate([{ width: `${w}px` }, { width: `${here.offsetWidth}px` }], FOLD); here.append(g);
  g.animate([{ translate: "0 0", opacity: 1 }, { translate: `${-26 * d}px 0`, opacity: 0 }], { ...SLIDE, duration: 260, fill: "forwards" }).onfinish = () => g.remove();
  word.animate([{ translate: `${30 * d}px 0`, opacity: 0 }, { translate: "0 0", opacity: 1 }], SLIDE);
}

function settle(): void {
  const y = scrollY;
  go(y < 24 ? "wide" : asked || inside || (!phone.matches && (hover || up > 40)) ? "open" : "small");
  top.toggleAttribute("data-get", y > innerHeight * 0.6);
  under();
}

/** 胶囊底下是哪一节：深色那一节上面跟着变深，渐隐的颜色也跟着换 */
let lands: { y: number; face: string; night: boolean }[] = [], land: (typeof lands)[number] | undefined;
function survey(): void {
  const page = getComputedStyle(document.body).backgroundColor, color = (e: Element) => { const c = getComputedStyle(e).backgroundColor; return /, 0\)$/.test(c) ? page : c; };
  lands = (sections.length ? sections : [document.body]).map((s) => ({ y: s.getBoundingClientRect().top + scrollY, face: color(s), night: false }));
  // 节里面自己换了底色的几块。没占满宽的，胶囊两边颜色不一样，那里就不垫渐隐
  for (const e of document.querySelectorAll<HTMLElement>("[data-land]")) {
    const r = e.getBoundingClientRect(), full = r.width > innerWidth * 0.9;
    lands.push({ y: r.top + scrollY, face: full ? color(e) : "", night: full && e.dataset.theme === "dark" });
    // 早一个像素：下一块紧挨着时，两个数在高分屏上会差一点小数，不能让这一条排到它后面
    if (e.parentElement!.getBoundingClientRect().bottom > r.bottom + 1) lands.push({ y: r.bottom + scrollY - 1, face: page, night: false });
  }
  lands.sort((a, b) => a.y - b.y);
  land = undefined; under();
}
function under(): void {
  const y = scrollY, next = lands.findLast((l) => l.y <= y + 38);
  top.toggleAttribute("data-seam", !next?.face || lands.some((l, i) => l.y > y && l.y < y + 90 && l.face !== lands[i - 1]?.face));
  if (!next || next === land) return;
  land = next; top.dataset.theme = next.night ? "dark" : document.documentElement.dataset.theme!; top.style.setProperty("--under", next.face);
}
new ResizeObserver(survey).observe(document.body);
new MutationObserver(survey).observe(document.documentElement, { attributeFilter: ["data-theme"] });
addEventListener("scroll", () => {
  const d = scrollY - last; last = scrollY;
  if (d > 4) { up = 0; asked = false; } else if (d < 0) up -= d;
  settle();
}, { passive: true });
addEventListener("resize", () => { if (ready) { measure(); seat(false); } settle(); });

bar.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { hover = true; setTimeout(settle, 80); } });
bar.addEventListener("pointerleave", () => { hover = false; setTimeout(settle, 280); });
top.addEventListener("focusin", (e) => { if ((e.target as Element).matches(":focus-visible")) { inside = true; settle(); } });
top.addEventListener("focusout", (e) => { if (!top.contains(e.relatedTarget as Node | null)) { inside = false; settle(); } });
here.addEventListener("click", () => { asked = true; settle(); });
toc.addEventListener("click", () => { asked = false; });
// 页面刚打开就点目录：后面几节还没排版，先全部放开，不然按估的高度停错地方
toc.addEventListener("click", () => { delete document.documentElement.dataset.lazy; void document.body.offsetHeight; }, { capture: true, once: true });
document.addEventListener("pointerdown", (e) => { if (asked && !bar.contains(e.target as Node)) { asked = false; settle(); } });
addEventListener("keydown", (e) => { if (e.key === "Escape" && at === "open") { asked = hover = inside = false; up = 0; settle(); } });

// 屏幕上半截里最靠后的一节。不能只看一条线：两节之间有空隙，线落在里面就谁都不算
const seen = new Set<Element>(), eye = new IntersectionObserver((list) => {
  for (const e of list) seen[e.isIntersecting ? "add" : "delete"](e.target);
  const s = sections.findLast((s) => seen.has(s)); if (s) read(parts.findIndex((q) => s.matches(q)));
}, { rootMargin: "0px 0px -55% 0px" });
for (const s of sections) eye.observe(s);

document.addEventListener("click", (e) => {
  const b = (e.target as Element).closest<HTMLElement>("[data-copy]");
  if (!b) return;
  const label = b.querySelector("span"), was = label?.textContent, name = b.getAttribute("aria-label");
  void put(b.dataset.copy!).then((ok) => {
    if (!ok || b.classList.contains("is-done")) return;
    b.classList.add("is-done"); if (label) label.textContent = b.dataset.done!; else b.setAttribute("aria-label", b.dataset.done!);
    setTimeout(() => { b.classList.remove("is-done"); if (label) label.textContent = was!; else if (name) b.setAttribute("aria-label", name); }, 1800);
  });
});
