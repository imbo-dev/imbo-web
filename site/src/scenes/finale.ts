import { links } from "../config/links";
import { Crowd, actor } from "../gl/crowd";
import { Stage, bubble } from "../gl/stage";
import { calm, clamp, cue, every, mix, smooth, spring } from "../lib/clock";
import { hug } from "../lib/hug";

const OUT = "cubic-bezier(.22,1,.36,1)";
/** 走一段：每帧给出 0 到 1 的进度和过去的秒数，走完返回 */
function tween(sec: number, step: (k: number, t: number) => void, done?: () => void): () => void {
  let from = -1;
  const stop = every((t) => { if (from < 0) from = t; const k = clamp((t - from) / sec); step(k, t - from); if (k >= 1) { stop(); done?.(); } });
  return stop;
}

/** 字断成差不多长的几行，气泡跟着收窄 */
function snug(...blobs: HTMLElement[]): void {
  for (const b of blobs) b.dataset.hug = "";
  hug(blobs, (b) => b.querySelector<HTMLElement>(".tx")!);
}

/** 收尾：两个会话先聊，访客想问就问，最后一句长成占满一屏的气泡。没人点也自己走到底，走过一遍就停在最后 */
export default function finale(root: HTMLElement): void {
  foot(root); online(root);
  const $ = <T extends HTMLElement = HTMLElement>(q: string, at: ParentNode = root) => at.querySelector<T>(q)!;
  const canvas = $<HTMLCanvasElement>("[data-room] > canvas"), big = $("[data-big]"), stage = Stage.create(canvas);
  const blobs = [...root.querySelectorAll<HTMLElement>(".blob")];
  if (calm.matches) { still(big); new ResizeObserver(() => snug(...blobs)).observe(root); return; }

  const room = $("[data-room]"), flow = $("[data-flow]"), log = $("[data-log]"), voice = $("[data-voice]"), end = $("[data-last]"), inner = $(".big-in", big);
  const opening = [...root.querySelectorAll<HTMLElement>("[data-open]")], qa = [...root.querySelectorAll<HTMLElement>("[data-qa]")], chips = [...root.querySelectorAll<HTMLElement>("[data-q]")];
  let stop: (() => void) | undefined, begun = false, state: "wait" | "talk" | "big" = "wait", asked = -1;

  // ———— 往上挤：话满了一屏，整段往上走。竖着的屏幕一屏装不满，从底下往上顶
  let y = 0, held = 0;
  const over = () => { const h = log.offsetHeight - held - flow.clientHeight; return innerHeight > innerWidth ? h : Math.max(h, 0); };
  const slide = () => { y = -over(); log.style.transform = `translateY(${y}px)`; };
  const jump = (to: number) => { log.style.transition = "none"; y = to; log.style.transform = `translateY(${to}px)`; };
  const free = () => { void log.offsetHeight; log.style.transition = ""; };

  // ———— 一句话：先冒三个点，再从点那么大铺开。从冒点起就按说完的样子排好版，只露出点那么大一块，铺开时别的东西都不用重排
  const line = (li: HTMLElement, n: number) => li.querySelectorAll<HTMLElement>("[data-ln]")[n]!;
  const cut = (blob: HTMLElement, right = 0, bottom = 0, left = 0) => `inset(0 ${right}px ${bottom}px ${left}px round ${getComputedStyle(blob).borderTopLeftRadius})`;
  /** 只露出点那么大一块，held 是盖住了多高。头像和尾巴挂在气泡底下，跟着提上来；这一块矮，圆角撑不满，尾巴按同样的比例缩小 */
  function fold(ln: HTMLElement): void {
    const blob = $(".blob", ln), dots = $(".dots", blob), tip = $(".tip", ln); snug(blob);
    const w = blob.offsetWidth - dots.offsetWidth, left = ln.classList.contains("ink"); held = blob.offsetHeight - dots.offsetHeight;
    const less = 1 - Math.min(dots.offsetHeight / 2 / parseFloat(getComputedStyle(blob).borderTopLeftRadius), 1), out = tip.offsetTop + tip.offsetHeight - tip.parentElement!.offsetHeight;
    blob.style.clipPath = cut(blob, left ? w : 0, held, left ? 0 : w); $(".face-d", ln).style.translate = `0 ${-held}px`;
    Object.assign(tip.style, { translate: `${(left ? -0.5 : 0.5) * less * tip.offsetWidth}px ${less * (tip.offsetHeight * 0.7 - out) - held}px`, scale: String(1 - less) });
  }
  function type(li: HTMLElement, n: number): void {
    const ln = line(li, n), blob = $(".blob", ln); li.classList.add("on"); ln.classList.add("on"); ln.dataset.typing = "";
    if (!blob.querySelector(".dots")) { const d = document.createElement("span"); d.className = "dots"; d.append(...[0, 1, 2].map(() => document.createElement("i"))); blob.append(d); }
    fold(ln); slide(); ln.animate([{ opacity: 0, transform: "translateY(14px) scale(.96)" }, { opacity: 1, transform: "none" }], { duration: 320, easing: OUT });
  }
  function say(li: HTMLElement, n: number): void {
    const ln = line(li, n), blob = $(".blob", ln); li.classList.add("on"); ln.classList.add("on");
    if (!("typing" in ln.dataset)) { snug(blob); slide(); return; }
    const face = $(".face-d", ln), tip = $(".tip", ln), open = { duration: 560, easing: OUT }, side = ln.classList.contains("ink") ? -10 : 10;
    delete ln.dataset.typing; $(".dots", blob).remove(); held = 0; slide();
    blob.animate([{ clipPath: blob.style.clipPath }, { clipPath: cut(blob) }], open); face.animate([{ translate: face.style.translate }, { translate: "0 0" }], open); tip.animate([{ translate: tip.style.translate, scale: tip.style.scale }, { translate: "0 0", scale: "1" }], open);
    blob.style.clipPath = face.style.translate = tip.style.translate = tip.style.scale = "";
    $(".tx", blob).animate([{ opacity: 0, transform: `translateX(${side}px)` }, { opacity: 1, transform: "none" }], { duration: 380, delay: 60, easing: OUT, fill: "backwards" });
  }

  // ———— 最后一句：一只小气泡鼓成一整屏
  let size = { w: 0, h: 0, x: 0, top: 0, rad: 0, tail: 0 }, k = 0, quit: (() => void) | undefined;
  function measure(): void {
    const s = getComputedStyle(big), rad = parseFloat(s.borderTopLeftRadius), tail = Math.max(rad * 0.52 - parseFloat(getComputedStyle($("[data-dock]")).paddingTop) * 0.8, 0), name = $(".nm", end).offsetHeight + parseFloat(getComputedStyle(end).rowGap || "0");
    // 顶上留一条，露出上一句的下半截，看得出它是接着说的
    const h = Math.max(flow.clientHeight - name - tail - (innerWidth > 760 ? clamp(innerHeight * 0.19, 84, 210) : clamp(innerHeight * 0.1, 52, 92)), 260), box = flow.getBoundingClientRect(), at = room.getBoundingClientRect();
    size = { w: flow.clientWidth, h, x: box.right - at.left, top: box.top - at.top, rad, tail }; Object.assign(inner.style, { width: `${size.w}px`, height: `${h}px` }); inner.style.setProperty("--h", `${h}px`); end.style.paddingBottom = `${tail}px`;
  }
  const dark = () => (document.documentElement.dataset.theme === "dark" ? 1 : 0);
  /** k 是长到多大：0 是只冒三个点的小气泡，1 是一整屏。born 是冒出来的程度 */
  function paint(born: number, hop: [number, number, number] | null, sharp = false): void {
    const u = clamp(innerWidth / 1100, 0.72, 1.5), h0 = 58 * u, w0 = 92 * u, unit = mix(u, size.rad / 27, clamp(k)), w = mix(w0, size.w, k), h = mix(h0, size.h, k);
    big.style.height = `${h}px`; inner.style.transform = sharp ? "" : `scale(${Math.min(w / size.w, h / size.h)})`; jump(-over());
    if (!stage?.ready()) { delete big.dataset["3d"]; Object.assign(big.style, { width: `${w}px`, marginLeft: "auto", scale: String(born) }); return; }
    if (!("3d" in big.dataset)) big.dataset["3d"] = ""; big.style.width = big.style.marginLeft = big.style.scale = "";
    const d = sharp ? Math.min(devicePixelRatio, 2) : Math.min(devicePixelRatio, 1.25);
    stage.resize(room.clientWidth, room.clientHeight, d); stage.begin();
    // 尾巴那个角不动，往左上鼓
    stage.draw([], bubble({ x: size.x - w / 2, y: size.top + y + big.offsetTop + h / 2, unit: unit * born, hw: w / 2 / unit, hh: h / 2 / unit, side: 1, dots: hop ? 1 - smooth(clamp(k * 5)) : 0, hop: hop ?? [0, 0, 0] }), { dark: dark(), shade: 0.8 });
  }
  // 停在最后不再每帧画了，画布被收走就换成平的，还回来再画成立体的
  if (stage) stage.changed = () => { if (state === "big" && !quit) { paint(1, null, true); free(); } };
  const hops = (t: number): [number, number, number] => [0, 1, 2].map((i) => Math.max(Math.sin(t * 6 - i * 0.75), 0)) as [number, number, number];
  function grow(): void {
    if (state === "big") return;
    state = "big"; stop?.(); settle?.(); quit?.(); end.classList.add("on"); measure(); k = 0;
    quit = tween(2.35, (_, t) => {
      k = t < 1.15 ? 0 : spring(t - 1.15, 0.78, 0.74); paint(spring(t, 0.42, 0.62), hops(t));
      if (k > 0.3) big.dataset.open = "";
    }, () => { k = 1; paint(1, null, true); free(); quit = undefined; });
  }
  /** 访客又问了：大气泡缩回去，让出地方 */
  function shrink(during: (e: number) => void, done: () => void): void {
    quit?.(); delete big.dataset.open; const from = k;
    quit = tween(0.46, (q) => { const e = 1 - (1 - q) ** 3; k = from * (1 - e); paint(Math.max(1 - q ** 4, 0.02), null); during(e); }, () => {
      end.classList.remove("on"); big.style.height = big.style.width = big.style.scale = ""; stage?.ready() && stage.begin(); jump(-over()); free(); quit = undefined; done();
    });
  }

  // ———— 开场和问答
  function begin(): void {
    if (begun) return; begun = true; state = "talk";
    const [a, b, c] = opening as [HTMLElement, HTMLElement, HTMLElement];
    stop = cue([0.1, () => type(a, 0)], [0.8, () => say(a, 0)], [1.5, () => type(b, 0)], [2.3, () => say(b, 0)], [3.2, () => type(c, 0)], [4.1, () => say(c, 0)], [8.6, whenSeen]);
  }
  /** 开场没演完就被打断：剩下的话一次说完 */
  const rest = () => { begun = true; for (const o of opening) say(o, 0); };
  /** 房间露出来多少 */
  const seen = () => { const r = room.getBoundingClientRect(); return (Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)) / r.height; };
  /** 大半露出来了才说最后一句，免得在看不见的地方演完 */
  function whenSeen(): void { if (seen() > 0.5) grow(); else stop = cue([0.4, whenSeen]); }

  /** 问的那句还在飞、回答还没说完，又来了别的事：这一问一答一次说完，不会丢，也不会一直冒着点 */
  let settle: (() => void) | undefined;
  function ask(i: number): void {
    const li = qa[i]!, q = line(li, 0), r = line(li, 1), text = $(".tx", r).textContent!, chip = chips[i]!.getBoundingClientRect(), wasBig = state === "big";
    stop?.(); settle?.(); rest(); asked = scrollY; state = "talk"; chips[i]!.dataset.asked = "";
    log.insertBefore(li, end); li.classList.add("on"); q.classList.add("on"); r.classList.remove("on");
    const blob = $(".blob", q); snug(blob); const slot = blob.getBoundingClientRect(), dx = chip.left - slot.left, dy = chip.top - slot.top, s = chip.height / slot.height, tip = $(".tip", q);
    blob.style.transformOrigin = "0 0"; let done = false; const move = (e: number) => { if (done) return; blob.style.transform = e < 1 ? `translate(${dx * (1 - e)}px, ${dy * (1 - e)}px) scale(${mix(s, 1, e)})` : ""; tip.style.cssText = e < 0.97 ? "scale: 0; transition: none" : ""; };
    move(0);
    flow.dataset.fly = ""; settle = () => { move(1); done = true; settle = undefined; delete flow.dataset.fly; say(li, 1); };
    const reply = () => { if (done) return; delete flow.dataset.fly; voice.textContent = `${chips[i]!.textContent} ${text}`; const wide = [...text].reduce((n, c) => n + (c > "\u2e80" ? 2 : 1), 0); stop = cue([0.25, () => type(li, 1)], [1.15, () => settle?.()], [Math.max(1.2 + wide * 0.095, 10), whenSeen]); };
    if (wasBig) shrink(move, reply); else { slide(); tween(0.52, (k) => move(1 - (1 - k) ** 3.4), reply); }
  }
  chips.forEach((c, i) => c.addEventListener("click", () => ask(i)));

  // 滚到页脚：不等了，直接说最后一句。刚问完、还没接着往下走的先不抢，让人把答案看完
  new IntersectionObserver(([e]) => { if (e!.intersectionRatio >= 0.3) begin(); if (!e!.isIntersecting && e!.boundingClientRect.top < 0 && state !== "big") { rest(); grow(); } }, { threshold: [0, 0.3] }).observe(room);
  const tail = $(".foot"), arrive = () => { if (state === "big" || (asked >= 0 && scrollY < asked + 60)) return; const f = tail.getBoundingClientRect(); if (innerHeight - f.top > f.height * 0.6) { rest(); grow(); } };
  new IntersectionObserver(arrive, { threshold: 0.6 }).observe(tail); addEventListener("scroll", arrive, { passive: true });

  let wide = innerWidth;
  new ResizeObserver(() => { if (innerWidth !== wide) { snug(...blobs.filter((b) => b.offsetWidth)); const ln = log.querySelector<HTMLElement>("[data-typing]"); if (ln) fold(ln); } if (state === "big" && !quit) { measure(); k = 1; paint(1, null, true); free(); } else if (innerWidth !== wide) { jump(-over()); free(); } wide = innerWidth; }).observe(room);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (state === "big" && !quit) requestAnimationFrame(() => paint(1, null, true)); });
}

/** 不想看动效：大气泡直接画好，立体的，一动不动 */
function still(big: HTMLElement): void {
  const canvas = document.createElement("canvas"), stage = Stage.create(canvas); if (!stage) return;
  canvas.setAttribute("aria-hidden", "true"); Object.assign(canvas.style, { position: "absolute", pointerEvents: "none" }); big.prepend(canvas); big.querySelector<HTMLElement>(".big-in")!.style.position = "relative";
  const paint = () => {
    if (!stage.ready()) { delete big.dataset["3d"]; requestAnimationFrame(paint); return; }
    const w = big.offsetWidth, h = big.offsetHeight, unit = parseFloat(getComputedStyle(big).borderTopLeftRadius) / 27, side = Math.ceil(unit * 34), below = Math.ceil(unit * 62);
    Object.assign(canvas.style, { left: `${-side}px`, top: `${-side}px`, width: `${w + side * 2}px`, height: `${h + side + below}px` }); stage.resize(w + side * 2, h + side + below, Math.min(devicePixelRatio, 2)); stage.begin();
    stage.draw([], bubble({ x: side + w / 2, y: side + h / 2, unit, hw: w / 2 / unit, hh: h / 2 / unit, dots: 0, side: 1 }), { dark: document.documentElement.dataset.theme === "dark" ? 1 : 0, shade: 0.7 }); big.dataset["3d"] = "";
  };
  stage.changed = paint; new ResizeObserver(() => requestAnimationFrame(paint)).observe(big); matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => requestAnimationFrame(paint));
}

/** 页脚的黑头：抬头看着大气泡；鼠标往哪边走，眼睛跟到哪边 */
function foot(root: HTMLElement): void {
  const box = root.querySelector<HTMLElement>(".foot")!, head = box.querySelector("[data-head]")!, crowd = Crowd.create(box.querySelector("canvas")!, root);
  if (!crowd) return;
  const me = actor({ ink: true, rise: 0 }); crowd.actors = [me];
  let mx = 0; addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") mx = e.clientX / innerWidth - 0.4; }, { passive: true });
  crowd.before = (t) => { me.look = { x: me.x + me.r * (0.75 + mx * 1.6 + 0.12 * Math.sin(t * 0.5)), y: me.y - me.r * 0.72 }; };
  const measure = () => { crowd.measure(); const p = crowd.at(head); Object.assign(me, { x: p.x, y: p.y, r: p.w / 2 }); crowd.lamp = bubble({ x: p.x + p.w * 0.5, y: p.y - p.w * 0.84, unit: p.w / 74 }); };
  measure(); new ResizeObserver(measure).observe(root);
}

/** 在线会话数，线上接口的真数。取不到、或者数目太小，整句不显示 */
function online(root: HTMLElement): void {
  const now = root.querySelector<HTMLElement>("[data-now]")!;
  fetch(links.stats, { signal: AbortSignal.timeout(6000) }).then((r) => r.json()).then((d: { sessions_live?: number }) => { const n = d.sessions_live; if (typeof n === "number" && n > 1) { now.textContent = root.dataset.liveOne!.replace("{n}", n.toLocaleString("en-US")); now.hidden = false; } }).catch(() => {});
}
