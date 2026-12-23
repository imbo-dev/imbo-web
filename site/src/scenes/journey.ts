import { calm, clamp, every, inOut, mix, smooth, span, spring } from "../lib/clock";
import type { Courier } from "../gl/courier";
import { bubble, type Bubble } from "../gl/stage";
import type { Hero } from "./hero";

/** 这句话路过的地方。钻进插孔、落进聊天时通知它们 */
export interface Stops {
  /** 接线板上，storefront 和 orders-api 的插孔 */
  board?: { into: HTMLElement; from: HTMLElement; arrive(on: boolean): void };
  /** 聊天窗口里，那条消息 */
  chat?: { slot: HTMLElement; land(on: boolean): void };
}
interface Place { x: number; y: number; w: number; h: number }

/** 从 a 到 b 的路：进度换成页面上的高度。有字的几段走得快，手停下来的时候气泡不会正好压在字上 */
function road(a: number, b: number, words: { top: number; bottom: number }[], half: number): (k: number) => number {
  const cuts = [a, b];
  for (const w of words) for (const y of [w.top - half, w.bottom + half]) if (y > a && y < b) cuts.push(y);
  cuts.sort((m, n) => m - n);
  const cost = [0];
  for (let i = 1; i < cuts.length; i++) { const y = (cuts[i - 1]! + cuts[i]!) / 2; cost.push(cost[i - 1]! + (cuts[i]! - cuts[i - 1]!) * (words.some((w) => y > w.top - half && y < w.bottom + half) ? 0.12 : 1)); }
  const all = cost[cost.length - 1]! || 1;
  return (k) => { const c = clamp(k) * all; let i = 1; while (i < cost.length - 1 && cost[i]! < c) i++; return mix(cuts[i - 1]!, cuts[i]!, span(c, cost[i - 1]!, cost[i]!)); };
}

/** 路的最后一段不跟滚动：过了这条线就自己走完，手停在哪里都不会卡在半道 */
const LAST = 0.82, last = (k: number) => (k > LAST ? 1 : k);

/** 首屏那只气泡跟着滚动走一路：离开首屏，钻进接线板的插孔，从对方那头出来，落进聊天，压成一条真的消息 */
export function journey(root: HTMLElement, hero: Hero, courier: Courier, stops: Stops): void {
  const say = root.querySelector<HTMLElement>("[data-say]")!, names = root.querySelector<HTMLElement>("[data-names]")!, quiet = [...document.querySelectorAll<HTMLElement>("[data-quiet]")];
  const b: Bubble = bubble();
  let live = false, begun = false, off = 0, end = 0, a1 = 0, b1 = 1, a2 = 2, b2 = 3, slot: Place, into: Place, from: Place, gap = { x: 0, y: 0, h: 0 }, lane = { x: 0, y: 0 }, mid = 1, lastY = scrollY, speed = 0;
  let q1 = 0, q2 = 0, arrived = false, landed = false, down1 = (k: number) => k, down2 = down1;

  const place = (el?: HTMLElement): Place => {
    if (!el) return { x: -1, y: -1, w: 0, h: 0 };
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + scrollY + r.height / 2, w: r.width, h: r.height };
  };
  function measure(): void {
    hero.measure(); courier.resize(hero.home.w);
    const vh = innerHeight;
    end = root.offsetHeight; mid = clamp(hero.home.w * 0.46, 118, 230) / 92; into = place(stops.board?.into); from = place(stops.board?.from); slot = place(stops.chat?.slot);
    // 从目录跳到接线板，停下来时它一定已经进了插孔：矮屏上插孔靠下，按插孔的位置算会差一点，卡在标题后面
    const desk = stops.board?.into.closest("section"), stop = desk ? desk.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(desk).scrollMarginTop) - parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) : Infinity;
    a1 = 4; b1 = Math.max(Math.min(into.y - vh * 0.52, a1 + (stop - a1) / (LAST + 0.03)), vh * 0.4);
    a2 = Math.max(b1 + 60, from.y - vh * 0.3); const win = place(stops.chat?.slot.closest<HTMLElement>(".win") ?? undefined);
    // 整个窗口都看得见的时候，正好落进去
    b2 = Math.max(a2 + vh * 0.5, win.y - win.h / 2 - Math.max((vh - win.h) / 2, 76) - 40);
    // 电脑上，聊天标题和说明之间有一条空当，从那里穿过去；手机上没有空当，靠走得快
    const head = document.querySelector<HTMLElement>("[data-chat] .head")!, [title, text] = [...head.children].map((c) => { const r = document.createRange(); r.selectNodeContents(c); return r.getBoundingClientRect(); }) as [DOMRect, DOMRect];
    const wide = text.left > title.right + 120;
    gap = { x: wide ? (title.right + text.left) / 2 : slot.x, y: place(head).y, h: head.offsetHeight };
    // 进了窗口，从上一条自己的消息左边那条空道下去，再横着停进自己那一行
    const own = place(document.querySelector<HTMLElement>("[data-chat] .is-own") ?? undefined); lane = { x: Math.max(own.x - own.w / 2 - mid * 46 - 18, win.x - win.w / 2 + mid * 46), y: own.y - own.h };
    const words = quiet.map((e) => ({ top: e.getBoundingClientRect().top + scrollY, bottom: e.getBoundingClientRect().bottom + scrollY, wide: e.closest(".head") && wide })).filter((w) => !w.wide);
    down1 = road(hero.home.y, into.y, innerWidth > 1000 ? [] : words, 46); down2 = road(from.y, slot.y, innerWidth > 1000 ? [] : words, 46);
  }
  measure();
  new ResizeObserver(measure).observe(document.body);

  every((t, dt) => {
    const y = scrollY, dark = document.documentElement.dataset.theme === "dark" ? 1 : 0, to1 = last(span(y, a1, b1)), to2 = last(span(y, a2, b2));
    const onHero = y < end;
    if ((courier.ready() && (!onHero || hero.ready())) !== live) {
      live = !live; off = 0; root.toggleAttribute("data-live", live);
      // 画布没了，首屏换回静态图。还回来的时候人可能已经滚到别处，气泡直接站到该在的地方
      if (live) { q1 = to1; q2 = to2; } else { say.style.opacity = "0"; names.style.opacity = ""; }
      if (!begun) { begun = true; arrived = q1 >= 1; landed = q2 >= 1; stops.board?.arrive(arrived); stops.chat?.land(landed); }
    }
    // 画布迟迟不还，聊天那边就不等这只气泡了
    if (!live) { off += dt; if (begun && !landed && off > 1.5) { landed = true; stops.chat?.land(true); } return; }
    speed += ((y - lastY) / Math.max(dt, 1 / 240) - speed) * (1 - Math.exp(-dt * 9)); lastY = y;
    // 气泡自己也有分量：滚动只说去哪，它晚一点点到
    const f = 1 - Math.exp(-dt * 11);
    q1 += (to1 - q1) * f; q2 += (to2 - q2) * f; if (Math.abs(to1 - q1) < 0.002) q1 = to1; if (Math.abs(to2 - q2) < 0.002) q2 = to2;
    if (q1 >= 1 !== arrived) { arrived = q1 >= 1; stops.board?.arrive(arrived); }
    if (q2 >= 1 !== landed) { landed = q2 >= 1; stops.chat?.land(landed); }

    // 两个头低头目送它的时候，眼睛会走到名字那里，名字先让开
    names.style.opacity = String(1 - smooth(span(q1, 0.1, 0.26)));
    const u0 = hero.home.w / 92, tip = clamp(speed / 9000, -0.5, 0.5);
    let words = 0;
    if (q1 < 1) {
      hero.step(dt, t, q1 > 0.02 ? { x: b.x, y: b.y + y } : null);
      const w = smooth(span(q1, 0, 0.14)), m = hero.msg;
      const x = mix(hero.home.x, into.x, inOut(q1) * 0.35 + q1 * 0.65), py = down1(q1);
      const dive = smooth(span(q1, 0.76, 1)), size = mix(mix(u0, mid, smooth(span(q1, 0, 0.5))), 0.05, dive);
      Object.assign(b, {
        ...m, x: mix(m.x, x + Math.sin(q1 * Math.PI) * innerWidth * 0.05, w), y: mix(m.y, py, w) - y,
        unit: mix(m.unit, size, w), show: Math.max(m.show, w), dots: mix(m.dots, 1, span(w, 0.45, 1)), hw: mix(m.hw, 46, w), hh: mix(m.hh, 29, w),
        side: m.side, roll: mix(m.roll, -0.12 + 0.55 * Math.sin(q1 * 5.2) + dive * 1.2, w), yaw: mix(m.yaw, 0.35 * Math.sin(q1 * 6), w), pitch: mix(m.pitch, 0.1 - tip, w),
      });
      if (w > 0) b.hop = hops(t, w);
      words = 1 - span(w, 0, 0.45); // 字先淡掉，点再出来，两样不叠在一起
      courier.show(b, dark, w * smooth(span(u0 - b.unit, 0, u0 * 0.35)));
      if (onHero) hero.draw({ ...b, y: b.y + y }, dark, 1 - w * 0.6);
    } else {
      if (onHero) { hero.step(dt, t, { x: into.x, y: into.y }); hero.draw({ ...hero.msg, show: 0 }, dark, 0); }
      if (q2 > 0 && q2 < 1) {
        // 从插孔里冒出来，绕开文字，飞到那条消息的旁边，最后一段压平、拉长，横着停进去，和页面上的气泡重合
        const born = spring(q2 * 5, 1.1, 0.62), fall = smooth(span(q2, 0.72, 1)), dock = smooth(span(q2, LAST, 1)), uL = slot.h / 58, py = down2(q2 / LAST);
        const x = py < gap.y ? mix(from.x, gap.x, smooth(span(py, from.y, gap.y - gap.h * 0.5))) : mix(gap.x, lane.x, smooth(span(py, gap.y + gap.h * 0.5, lane.y)));
        Object.assign(b, {
          x: mix(x, slot.x, dock), y: py - y, show: smooth(span(q2, 0, 0.04)), unit: mix(mix(0.05, mid, clamp(born, 0, 1.15)), uL, fall),
          hw: mix(46, slot.w / 2 / uL, dock), hh: 29, cr: mix(27, 18 / uL, fall), flat: smooth(span(q2, 0.84, 0.98)),
          side: 1, tail: 1 - smooth(span(q2, 0.84, 0.97)),
          dots: 1 - smooth(span(q2, 0.84, 0.92)), roll: (0.16 + 0.35 * Math.sin(q2 * 7)) * (1 - fall), yaw: 0.4 * Math.sin(q2 * 6.5) * (1 - fall), pitch: (0.1 - tip) * (1 - fall),
        });
        b.hop = hops(t, 1 - fall);
        courier.show(b, dark, 1 - fall);
      } else courier.hide();
    }
    write(hero, say, b, y, words);
  });
}

const hops = (t: number, k: number) => [0, 1, 2].map((i) => Math.max(Math.sin(t * 5.4 - i * 0.75), 0) * k) as [number, number, number];

/** 气泡上的字是真的文字，跟着气泡走；气泡一离开首屏就换成三个点 */
function write(hero: Hero, say: HTMLElement, b: Bubble, y: number, k: number): void {
  const on = k > 0.01 && hero.text !== "" && !(calm.matches && k < 1);
  if (on && say.dataset.text !== hero.text) { say.dataset.text = hero.text; say.replaceChildren(...hero.text.split("\n").map((l) => { const s = document.createElement("span"); s.textContent = l; return s; })); }
  say.style.opacity = on ? String(hero.ink * k) : "0";
  if (!on) return;
  const s = (b.unit * 10.6) / 100;
  say.style.transform = `translate(-50%,-50%) translate(${b.x.toFixed(2)}px,${(b.y + y).toFixed(2)}px) rotate(${b.roll.toFixed(4)}rad) scale(${(s * Math.cos(b.yaw)).toFixed(4)},${(s * Math.cos(b.pitch)).toFixed(4)})`;
}
