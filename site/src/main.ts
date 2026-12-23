import { Courier } from "./gl/courier";
import { calm, idle } from "./lib/clock";
import { board } from "./scenes/board";
import { chat } from "./scenes/chat";
import { Hero } from "./scenes/hero";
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
near("[data-price]", () => import("./scenes/price"));
near("[data-fin]", () => import("./scenes/finale"));

/** 看不见的版块，里面转个不停的小动画先停住（site.css 的 .is-off） */
const seen = new IntersectionObserver((es) => { for (const e of es) e.target.classList.toggle("is-off", !e.isIntersecting); });
for (const s of document.querySelectorAll("main > section")) seen.observe(s);

/** 首屏和那句话一路要经过的两处，等页面画完第一屏再动手 */
const start = () => {
  const hero = $("[data-hero]"), desk = $("[data-desk]"), talk = $("[data-chat]");
  if (!hero || !desk || !talk) return;
  const pair = calm.matches ? null : Hero.create(hero, JSON.parse(hero.dataset.lines!)), b = board(desk), c = chat(talk);
  // 没有显卡或不想看动效：板子进视口自己连，对话直接是演完的样子
  const still = () => new IntersectionObserver(([e], o) => { if (e!.isIntersecting) { b.arrive(true); o.disconnect(); } }, { threshold: 0.45 }).observe(desk);
  idle(() => { const courier = pair && Courier.create(pair.home.w, [hero, desk, talk]); if (pair && courier) journey(hero, pair, courier, { board: b, chat: c }); else still(); idle(open); });
  const hush = $("[data-hush]", hero);
  hush?.addEventListener("click", () => { const off = hush.classList.toggle("is-off"); if (pair) pair.paused = off; hush.setAttribute("aria-label", (off ? hush.dataset.play : hush.dataset.pause)!); });
};
/** 首屏之后的版块一开始不排版（site.css），这里趁空一节一节放开。量一下高度是逼它现在就排：iOS 的 Safari 会拖着，目录跳过去就按估的高度停错地方 */
const later = [...document.querySelectorAll<HTMLElement>("main > section:nth-of-type(n + 4)")];
const open = () => { const s = later.shift(); if (s) { s.style.contentVisibility = "visible"; void s.offsetHeight; idle(open); } };
if (document.readyState === "complete") start(); else addEventListener("load", () => setTimeout(start, 60), { once: true });
