import { Roll } from "../gl/roll";
import { calm, clamp, cue, every, idle, inOut, mix } from "../lib/clock";

/** 气泡的尾巴，和 site.css 的 --tail 是同一条线，这里在右边，翻过来用 */
const TAIL = "M1.5 10C4.6 13.8 10.1 17.2 18.6 17.9C19.7 18 20.1 17 19.4 16.2C16.5 12.6 16 9.3 17 4.2L17 0L0 0L0 10Z";
type Point = [number, number];
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1];

/** 盖在原文上的那只蓝气泡，能卷起来，也能盖回去。没有显卡就没有它，原文一直露着。from 在头一次画好时叫，说从哪头开始 */
function sticker(box: HTMLElement, names: { open: string; shut: string; who: string; time: string }, from: () => 0 | 1) {
  const canvas = document.createElement("canvas"), roll = Roll.create(canvas); if (!roll) return null;
  const text = box.querySelector<HTMLElement>(".raw-t")!, body = text.querySelector<HTMLElement>(".body")!, grip = document.createElement("button");
  canvas.className = "skin"; canvas.ariaHidden = "true"; grip.className = "grip focus-ring"; grip.type = "button"; grip.hidden = true; box.append(canvas, grip);
  /** 卷了多少，0 是盖着，1 是卷到右下角停住 */
  let k = 0, rest = -1, laid = false, stop: (() => void) | undefined, dir: Point = [1, 0], big = 1, shut = 0, open = 1, x0 = 0, y0 = 0, w = 0, h = 0, r = 0, lip = 4, left = 0, top = 0;
  // 刚开始只是翘起一个角，弯得缓，也没有影子；翻过去以后才卷紧
  const up = () => clamp(k * 9), R = () => big * mix(1.7, 1, up()), to = () => mix(shut, open, k);

  function draw(): void {
    if (!laid) return;
    const c = to(), rr = R(); roll!.draw(dir, c, rr, y0 - top, h, lip, document.documentElement.dataset.theme === "dark", up());
    // 抓手跟着卷筒走：卷筒露在上面的那一层是从 c 往回 π 个半径的地方，看它在贴纸里有多长
    const m = c + left * dir[0] + top * dir[1], u = m - Math.PI * rr, along: Point = [dir[1], -dir[0]], cut: number[] = [];
    for (const x of [x0, x0 + w]) { const y = (u - x * dir[0]) / dir[1]; if (y >= y0 && y <= y0 + h) cut.push(dot([x, y], along)); }
    for (const y of [y0, y0 + h]) { const x = (u - y * dir[1]) / dir[0]; if (x >= x0 && x <= x0 + w) cut.push(dot([x, y], along)); }
    const a = Math.min(...cut), b = Math.max(...cut), v = (a + b) / 2, long = Math.max(b - a, 56), wide = Math.max(rr * 2 + 14, 44);
    grip.style.cssText = `width:${long}px;height:${wide}px;transform:translate(${m * dir[0] + v * along[0] - long / 2}px,${m * dir[1] + v * along[1] - wide / 2}px) rotate(${Math.atan2(along[1], along[0])}rad)`;
    grip.ariaLabel = k > 0.5 ? names.shut : names.open;
  }

  /** 量好、画好贴纸，传给显卡。slow 是还没人在看：传的那一下留到下一个空档，不和画挤在同一帧 */
  function measure(slow = false): void {
    const at = box.getBoundingClientRect(), t = text.getBoundingClientRect(), page = document.documentElement.clientWidth, slim = page <= 760;
    const mx = Math.min(at.left - 6, page * 0.03), my = slim ? 22 : page * 0.026, foot = slim ? 62 : my * 1.25;
    x0 = t.left - at.left - mx; y0 = t.top - at.top - my; w = t.width + mx * 2; h = t.height + my + foot; r = 26 + page * 0.028; big = clamp(page * 0.03, 18, 58); lip = slim ? 3 : page * 0.0032;
    const deg = ((slim ? 56 : 20) * Math.PI) / 180, em = r / 1.29; dir = [Math.cos(deg), Math.sin(deg)];
    // 画布横着铺满一屏，卷筒的两头会伸到贴纸外面；底下那头连影子伸出去多少，看卷得多陡
    left = -at.left; top = y0 - big; const tall = Math.ceil(h + big * (2.8 + 6.7 * dir[1])); Object.assign(canvas.style, { left: `${left}px`, top: `${top}px`, width: `${page}px`, height: `${tall}px` });
    const p = (x: number, y: number): Point => [x - left, y - top], range = document.createRange(), css = getComputedStyle(body);
    // 卷到哪停：卷筒正好让开每一行字，和批注点亮时的底色
    const nodes = document.createTreeWalker(text, NodeFilter.SHOW_TEXT); let far = 0;
    while (nodes.nextNode()) { const e = nodes.currentNode.parentElement!; range.selectNodeContents(nodes.currentNode); for (const q of (e.matches("mark") ? e : range).getClientRects()) if (q.width > 1) far = Math.max(far, dot(p(q.right - at.left, q.bottom - at.top), dir)); }
    open = far + big * 1.25; shut = dot(p(x0 + r, y0 + r), dir) - r + Math.max(big * 0.8, 20);
    // 贴纸上的字和底下的原文逐字对齐：位置从页面上量，画的时候一个字一个字放
    const probe = document.createElement("i"); probe.style.cssText = "display:inline-block"; body.prepend(probe); const base = probe.getBoundingClientRect().bottom; probe.remove();
    const said: [string, number, number][] = [], words = document.createTreeWalker(body, NodeFilter.SHOW_TEXT); let first = NaN;
    while (words.nextNode()) { const n = words.currentNode as Text; for (let i = 0; i < n.length; i++) { range.setStart(n, i); range.setEnd(n, i + 1); const q = range.getBoundingClientRect(); if (!q.width) continue; if (Number.isNaN(first)) first = q.top; said.push([n.data[i]!, q.left - at.left - left, q.top - first + base - at.top - top]); } }
    const send = roll!.sheet(page, tall, {
      shape(g) { const [x, y] = p(x0, y0); g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); g.save(); g.translate(x + w - em * 1.571, y + h + em * 0.571 - em * 1.286); g.scale((em * 1.571) / 22, (em * 1.286) / 18); g.fill(new Path2D(TAIL)); g.restore(); },
      words(g) {
        g.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`; for (const [c, x, y] of said) g.fillText(c, x, y);
        // 聊天里这条消息本来就带的：谁发的，几点
        const size = parseFloat(getComputedStyle(text).fontSize), line = parseFloat(getComputedStyle(text).lineHeight), [x, y] = p(t.left - at.left, t.top - at.top); g.fillStyle = "rgb(0 190 0)"; g.font = `600 ${size * 1.06}px ${getComputedStyle(document.body).fontFamily}`;
        g.fillText(names.who, x, y + line * 0.5 + size * 0.37); g.textAlign = "right"; g.fillText(names.time, x + t.width, y + t.height + foot - my * 0.62);
      },
    });
    const show = () => { if (!roll!.ready) return; if (rest < 0) k = rest = from(); send(); laid = true; grip.hidden = false; draw(); };
    if (slow) idle(show); else show();
  }

  function go(goal: number, time: number, wait = 0): void {
    stop?.(); stop = undefined; if (calm.matches) { k = goal; draw(); return; }
    const from = k; let t0 = -1;
    stop = every((t) => { if (t0 < 0) t0 = t + wait; const e = clamp((t - t0) / time); k = mix(from, goal, inOut(e)); draw(); if (e === 1) { stop?.(); stop = undefined; } });
  }
  let swallow = false, held: { x: number; y: number; k: number; moved: boolean; v: number; t: number } | null = null;
  grip.addEventListener("pointerdown", (e) => { stop?.(); stop = undefined; swallow = false; grip.setPointerCapture(e.pointerId); held = { x: e.clientX, y: e.clientY, k, moved: false, v: 0, t: e.timeStamp }; });
  grip.addEventListener("pointermove", (e) => { if (!held) return; const by = dot([e.clientX - held.x, e.clientY - held.y], dir); if (Math.abs(by) > 4) held.moved = true; if (!held.moved) return; const next = clamp(held.k + by / (open - shut)); held.v = (next - k) / Math.max(e.timeStamp - held.t, 1); held.t = e.timeStamp; k = next; draw(); });
  const drop = () => { if (!held) return; const { moved, v } = held; held = null; if (moved) { swallow = true; go((rest = k + v * 160 > 0.5 ? 1 : 0), 0.55); } };
  grip.addEventListener("pointerup", drop); grip.addEventListener("pointercancel", drop);
  grip.addEventListener("click", () => { if (swallow) { swallow = false; return; } go((rest = 1 - rest), 1.1); });
  // 鼠标移上去先松一点，看得出能拽
  const tease = (e: PointerEvent, by: number) => { if (e.pointerType === "mouse" && !held && !stop) go(Math.abs(rest - by), 0.32); };
  grip.addEventListener("pointerenter", (e) => tease(e, 0.022)); grip.addEventListener("pointerleave", (e) => tease(e, 0));
  roll.changed = () => { laid = false; grip.hidden = true; if (roll.ready) void document.fonts.ready.then(() => idle(() => measure(true))); };
  new ResizeObserver(() => { if (laid && box.offsetWidth) measure(); }).observe(box);
  new MutationObserver(draw).observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return { play: (wait: number) => go((rest = 1), 1.7, wait) };
}

/** 原文和批注：看到时依次点亮一遍，之后点哪条亮哪条 */
export default function raw(root: HTMLElement): void {
  const notes = [...root.querySelectorAll<HTMLElement>("[data-note]")], marks = [...root.querySelectorAll<HTMLElement>("[data-of]")]; let stop: (() => void) | undefined;
  const lit = (n: number) => { for (const e of notes) e.setAttribute("aria-pressed", String(+e.dataset.note! === n)); for (const m of marks) m.classList.toggle("is-lit", +m.dataset.of! === n); };
  for (const e of notes) { const n = +e.dataset.note!, on = () => { stop?.(); lit(n); }; e.addEventListener("click", on); e.addEventListener("pointerenter", (p) => { if (p.pointerType === "mouse") on(); }); }
  const box = root.querySelector<HTMLElement>(".raw-g")!, text = box.querySelector<HTMLElement>(".raw-t")!; let play = false;
  // 画好的时候已经滚到眼前就不演了，直接是卷开的，免得看着原文又被盖上
  const skin = sticker(box, { open: root.dataset.open!, shut: root.dataset.shut!, who: root.dataset.who!, time: root.dataset.time! }, () => ((play = !calm.matches && text.getBoundingClientRect().top > innerHeight) ? 0 : 1));
  if (calm.matches) { lit(0); return; }
  new IntersectionObserver(([e], o) => { if (e!.isIntersecting) { o.disconnect(); const from = play ? 2.7 : 0.5; if (play) skin?.play(0.5); stop = cue(...notes.map((_, i): [number, () => void] => [from + i * 1.3, () => lit(i)]), [from + notes.length * 1.3, () => lit(0)]); } }, { rootMargin: "0px 0px -42%" }).observe(text);
}
