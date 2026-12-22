import { board } from "./scenes/board";
import { chat } from "./scenes/chat";
import { journey } from "./scenes/journey";

const $ = <T extends HTMLElement = HTMLElement>(q: string, at: ParentNode = document) => at.querySelector<T>(q);

/** 其余各节离视口还有一屏时才去取脚本 */
const near = (q: string, load: () => Promise<{ default(root: HTMLElement): void }>) => {
  const el = $(q); if (!el) return;
  new IntersectionObserver(([e], o) => { if (e!.isIntersecting) { o.disconnect(); load().then((m) => m.default(el)).catch(() => delete document.documentElement.dataset.play); } }, { rootMargin: "110% 0px" }).observe(el);
};
near("[data-index]", () => import("./scenes/index"));
near("[data-chan]", () => import("./scenes/channel"));
near("[data-thread]", () => import("./scenes/thread"));
near("[data-phone]", () => import("./scenes/phone"));
near("[data-keys]", () => import("./scenes/keys"));
near("[data-raw]", () => import("./scenes/raw"));
near("[data-fin]", () => import("./scenes/finale"));

/** 首屏和那句话一路要经过的两处，等页面画完第一屏再动手 */
const start = () => {
  const hero = $("[data-hero]"), desk = $("[data-desk]"), talk = $("[data-chat]");
  if (!hero || !desk || !talk) return;
  const b = board(desk), c = chat(talk), trip = journey(hero, JSON.parse(hero.dataset.lines!), { board: b, chat: c });
  // 没有显卡或不想看动效：板子进视口自己连，对话直接是演完的样子
  if (!trip) new IntersectionObserver(([e], o) => { if (e!.isIntersecting) { b.arrive(true); o.disconnect(); } }, { threshold: 0.45 }).observe(desk);
  const hush = $("[data-hush]", hero);
  hush?.addEventListener("click", () => { const off = hush.classList.toggle("is-off"); trip?.pause(off); hush.setAttribute("aria-label", (off ? hush.dataset.play : hush.dataset.pause)!); });
};
if (document.readyState === "complete") start(); else addEventListener("load", () => setTimeout(start, 60), { once: true });
