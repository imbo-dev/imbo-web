import { calm } from "../lib/clock";
import { put } from "../lib/put";

/** 能搜到的一处：一个标题、一段话、表格的一行，或者代码里的一行。at 是命中的字从第几个开始 */
interface Spot { e: HTMLElement; text: string; low: string; sec: string; head: boolean; at: number }

/** 接入说明：换代码的写法、复制、目录跟着走、在本页里找 */
export default function doc(root: HTMLElement): void {
  const html = document.documentElement, $ = <E extends HTMLElement = HTMLElement>(q: string) => root.querySelector<E>(q)!, $$ = (q: string) => [...root.querySelectorAll<HTMLElement>(q)];
  const seen = (e: Element) => e.getClientRects().length > 0, wide = matchMedia("(min-width: 1000px)");
  const voice = $("[data-voice]"), say = (text: string) => { voice.textContent = voice.textContent === text ? `${text}\u00a0` : text; }; // 一样的话读屏不念第二遍，补一个看不见的空格

  /* 代码块 */
  const tabs = $$("[data-tab]"), pres = $$("pre");
  /** 横着放不下的才让键盘停一下 */
  const stops = () => { for (const p of pres) if (seen(p)) { if (p.scrollWidth > p.clientWidth) p.tabIndex = 0; else p.removeAttribute("tabindex"); } };
  function pick(tab: HTMLElement): void {
    const lang = tab.dataset.tab!, box = tab.closest("[data-box]")!, was = box.getBoundingClientRect().top;
    html.style.overflowAnchor = "none"; // 上面的块一变高矮，浏览器自己也会挪，两边都挪就过头了
    html.dataset.code = lang;
    for (const t of tabs) { const on = t.dataset.tab === lang; t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1; }
    scrollBy({ top: box.getBoundingClientRect().top - was, behavior: "instant" });
    requestAnimationFrame(() => { html.style.overflowAnchor = ""; });
    stops(); if (ask.value) search();
  }
  for (const t of tabs) {
    t.addEventListener("click", () => pick(t));
    t.addEventListener("keydown", (e) => {
      const row = [...t.parentElement!.children] as HTMLElement[], i = row.indexOf(t), to = ({ ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: -1 } as Record<string, number>)[e.key];
      if (to === undefined || e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault(); const next = row.at(to % row.length)!; pick(next); next.focus({ preventScroll: true });
    });
  }
  const key = $<HTMLTemplateElement>("[data-key]").content.firstElementChild!;
  for (const box of $$("[data-body] [data-box]")) {
    const b = key.cloneNode(true) as HTMLElement, bar = box.querySelector("[data-bar]"); let timer = 0;
    if (bar) bar.append(b); else box.prepend(b);
    b.addEventListener("click", async () => {
      const pre = [...box.querySelectorAll("pre")].find(seen)!;
      if (!await put(pre.textContent!.trimEnd())) { getSelection()!.selectAllChildren(pre); say(voice.dataset.failed!); return; }
      say(voice.dataset.copied!); b.classList.add("is-done"); clearTimeout(timer); timer = window.setTimeout(() => b.classList.remove("is-done"), 1800);
    });
  }
  stops(); addEventListener("resize", stops);

  /* 目录 */
  const fold = $<HTMLDetailsElement>("[data-fold]"), pane = fold.parentElement!, toc = $("[data-toc]"), links = [...toc.querySelectorAll("a")], secs = $$("[data-sec]"), inside = new Set<Element>();
  let now = "", held = 0, end = false;
  delete fold.dataset.snap;
  function mark(id: string): void {
    if (id === now) return;
    now = id; const a = links.find((x) => x.hash === `#${id}`), r = a?.getBoundingClientRect(), p = pane.getBoundingClientRect();
    for (const x of links) if (x === a) x.setAttribute("aria-current", "true"); else x.removeAttribute("aria-current");
    for (const li of toc.querySelectorAll(":scope > ol > li")) li.classList.toggle("is-in", !!a && li.contains(a));
    // 目录比一屏还长时，当前那一项也要露出来。只滚目录自己：scrollIntoView 会把页面一起拉走
    if (r?.height) pane.scrollTop += Math.min(0, r.top - p.top - 60) + Math.max(0, r.bottom - p.bottom + 14);
  }
  function look(): void {
    if (performance.now() < held) return; // 刚从链接过来：短的一节停在页首时，下一节也已经进来了，先以点的为准
    const s = (end && secs.at(-1)) || secs.findLast((x) => inside.has(x));
    if (s) mark(s.dataset.sec!); else if (secs[0]!.getBoundingClientRect().top > 0) mark(""); // 正好落在两节之间的空里，不改
  }
  const eye = new IntersectionObserver((list) => { for (const e of list) inside[e.isIntersecting ? "add" : "delete"](e.target); look(); }, { rootMargin: "-96px 0px -70% 0px" });
  for (const s of secs) eye.observe(s);
  // 最后一节太短，滚到底也够不着页首
  new IntersectionObserver((list) => { end = list.at(-1)!.intersectionRatio >= 0.9; look(); }, { threshold: 0.9 }).observe($("[data-end]"));
  /** 窄屏上目录折在正文上面，去哪一节之前先收起来，一下收完，不然落点会跟着往上跑 */
  function shut(): void { if (wide.matches) return; fold.dataset.snap = ""; fold.open = false; requestAnimationFrame(() => requestAnimationFrame(() => delete fold.dataset.snap)); }
  const arrive = (hash: string) => { if (!hash) return; held = performance.now() + 400; mark(hash.slice(1)); };
  toc.addEventListener("click", (e) => { const a = (e.target as Element).closest("a"); if (!a) return; shut(); arrive(a.hash); });
  arrive(location.hash); addEventListener("hashchange", () => arrive(location.hash)); // 正文里的链接，和从别处直接到某一节
  wide.addEventListener("change", () => { fold.open = wide.matches; });

  /* 在本页里找 */
  const ask = $<HTMLInputElement>("[data-ask]"), wipe = $("[data-wipe]"), hits = $("[data-hits]"), none = $("[data-none]"), names = new Map(links.map((a) => [a.hash.slice(1), a.textContent!.trim()]));
  let spots: Spot[] | undefined, found: Spot[] = [], at = -1;
  const gather = (): Spot[] => [...$("[data-body]").querySelectorAll<HTMLElement>("h2, h3, p, li, tr, .line")].filter((e) => !e.closest("thead") && !(e.matches("li") && e.querySelector("p"))).map((e) => {
    const sec = e.closest<HTMLElement>("[data-sec]")!.dataset.sec!, head = /^H/.test(e.tagName), text = (head ? names.get(sec)! : e instanceof HTMLTableRowElement ? [...e.cells].map((c) => c.textContent).join("  ") : e.textContent!).trimEnd();
    return { e, text, low: text.toLowerCase(), sec, head, at: 0 };
  });
  function aim(i: number): void {
    at = i; [...hits.children].forEach((li, k) => li.setAttribute("aria-selected", String(k === i)));
    if (i < 0) ask.removeAttribute("aria-activedescendant"); else ask.setAttribute("aria-activedescendant", `hit-${i}`);
  }
  /** 一条结果：上面小字写在哪一节，下面是命中的那一小段 */
  function row(s: Spot, i: number, words: RegExp): HTMLElement {
    const li = document.createElement("li"), where = document.createElement("small"), bit = document.createElement("span");
    const from = s.at > 40 ? s.at - 24 : 0, to = from + 110, piece = `${from ? "…" : ""}${s.text.slice(from, to)}${s.text.length > to ? "…" : ""}`;
    piece.split(words).forEach((t, k) => { if (k % 2) { const m = document.createElement("mark"); m.textContent = t; bit.append(m); } else bit.append(t); });
    if (s.e.matches(".line")) bit.className = "is-code";
    if (!s.head) { where.textContent = names.get(s.sec)!; li.append(where); }
    li.id = `hit-${i}`; li.setAttribute("role", "option"); li.append(bit);
    li.addEventListener("pointermove", () => { if (at !== i) aim(i); }); li.addEventListener("click", () => go(s));
    return li;
  }
  function search(): void {
    const q = ask.value.trim(), words = q.toLowerCase().split(/\s+/).filter(Boolean).sort((a, b) => b.length - a.length), on = words.length > 0;
    // 标题里就有的排前面，其余照页面上的顺序
    found = on ? (spots ??= gather()).filter((s) => words.every((w) => s.low.includes(w)) && seen(s.e)).sort((a, b) => Number(b.head) - Number(a.head)) : [];
    for (const s of found) s.at = Math.min(...words.map((w) => s.low.indexOf(w)));
    const any = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
    hits.replaceChildren(...found.map((s, i) => row(s, i, any))); aim(found.length ? 0 : -1); pane.scrollTop = 0;
    toc.hidden = on; hits.hidden = !found.length; none.hidden = !on || found.length > 0; wipe.hidden = !ask.value;
    none.textContent = none.dataset.none!.replace("{q}", () => q); ask.setAttribute("aria-expanded", String(found.length > 0));
    if (on) say(found.length ? voice.dataset.count!.replace("{n}", String(found.length)) : none.textContent);
  }
  const clear = () => { ask.value = ""; search(); };
  function go(s: Spot): void {
    const pre = s.e.closest("pre");
    shut(); held = performance.now() + 400; history.pushState(null, "", `#${s.sec}`); mark(s.sec);
    s.e.scrollIntoView({ block: s.head ? "start" : "center", behavior: "instant" });
    if (pre) pre.scrollLeft = (s.e.offsetWidth * s.at) / s.text.length - pre.clientWidth / 2; // 长行里命中的字可能在右边看不见的地方
    s.e.tabIndex = -1; s.e.style.outline = "none"; s.e.focus({ preventScroll: true }); // 接着按 Tab 就从这里往下走
    const c = "var(--semantic-color-scale-blue-200)", lit = { backgroundColor: c, boxShadow: `0 0 0 .3em ${c}` };
    s.e.animate([lit, { ...lit, offset: 0.55 }, { backgroundColor: "transparent", boxShadow: "0 0 0 .3em transparent" }], { duration: 1700, easing: calm.matches ? "step-end" : "linear" });
  }
  ask.addEventListener("input", (e) => { if (!(e as InputEvent).isComposing) search(); });
  ask.addEventListener("compositionend", search);
  ask.addEventListener("keydown", (e) => {
    if (e.isComposing || e.keyCode === 229) return; // Safari 里选定拼写的那一下回车，isComposing 已经是 false，只能看 229
    if (e.key === "Escape") { e.preventDefault(); if (ask.value) clear(); else ask.blur(); }
    else if (e.key === "Enter" && found[at]) { e.preventDefault(); go(found[at]); }
    else if (/^Arrow(Up|Down)$/.test(e.key) && found.length) { e.preventDefault(); aim((at + (e.key === "ArrowDown" ? 1 : found.length - 1)) % found.length); hits.children[at]!.scrollIntoView({ block: "nearest", behavior: "instant" }); }
  });
  wipe.addEventListener("click", () => { clear(); ask.focus(); });
  addEventListener("keydown", (e) => {
    if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey || e.isComposing || (e.target as Element).closest?.("input, textarea, select, [contenteditable]")) return;
    e.preventDefault(); fold.open = true; ask.focus(); ask.select();
  });
}
