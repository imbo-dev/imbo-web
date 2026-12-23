import { Cables } from "../gl/cables";
import { calm, clamp, every, idle, inOut, mix, span } from "../lib/clock";

interface Node { x: number; y: number; px: number; py: number }
interface End { jack: number; x: number; y: number; from: number; to: number; at: number; lift: number }
interface Cord { a: End; b: End; nodes: Node[]; slack: number; pulse: number; goal: number; /** 上一步走了多久 */ dt: number }
/** GLOW 是一道光走完一根线的秒数；连着 STILL 帧没动就算停稳 */
const N = 26, YOU = 14, STORE = 0, ORDERS = 10, GLOW = 0.95, STILL = 10;
const end = (jack: number): End => ({ jack, x: 0, y: 0, from: jack, to: jack, at: -9, lift: 0 });

/** 接线板。线是一串点，每帧按重力垂、按长度拉回来 */
export function board(desk: HTMLElement): { into: HTMLElement; from: HTMLElement; arrive(on: boolean): void } {
  const canvas = desk.querySelector("canvas")!, redo = desk.querySelector<HTMLButtonElement>("[data-redo]")!;
  // 有显卡就让显卡画。没有显卡，或者不想看动效、只画一张静止的，用二维画布画同一个样子
  const cables = calm.matches ? null : Cables.create(canvas), g = canvas.getContext("2d")!; if (!cables) canvas.addEventListener("contextrestored", () => draw(now));
  const jacks = [...desk.querySelectorAll<HTMLElement>("[data-jack]")].filter((j) => j.offsetWidth), hole = (i: number) => jacks[i]!.querySelector<HTMLElement>(".hole")!;
  const full = jacks.length > 20;
  const plan: [number, number][] = full ? [[STORE, ORDERS], [6, 17], [19, 16], [24, 23]] : [[STORE, ORDERS], [3, 12], [17, 6], [16, 19]];
  const cords: Cord[] = plan.map(([a, goal]) => ({ a: end(a), b: end(YOU), nodes: [], slack: 1.18, pulse: -1, goal, dt: 1 / 60 }));
  let spots: { x: number; y: number }[] = [], W = 0, H = 0, S = 1, now = 0, stop: (() => void) | undefined;
  let held: { end: End; cord: Cord } | null = null, touched = false, direct = false;
  const queue: { at: number; run(): void }[] = [];
  /** 连着多少帧没动。线停稳、光也走完了，就不算也不画 */
  let calmFor = 0, lit = false, dark = false;

  function measure(): void {
    const box = desk.getBoundingClientRect(), d = Math.min(devicePixelRatio, 2);
    W = box.width; H = box.height; canvas.width = W * d; canvas.height = H * d;
    S = hole(0).offsetWidth / 44;
    spots = jacks.map((_, i) => { const r = hole(i).getBoundingClientRect(); return { x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height / 2 }; });
    for (const c of cords) { for (const e of [c.a, c.b]) if (held?.end !== e) Object.assign(e, spots[e.jack], { at: -9, jack: e.to, from: e.to }, spots[e.to]); lay(c); }
    calmFor = 0; lights(); draw(now);
  }
  /** 重新铺一根线，再让它自己垂到位 */
  function lay(c: Cord): void {
    c.nodes = Array.from({ length: N }, (_, i) => { const k = i / (N - 1), x = mix(c.a.x, c.b.x, k), y = mix(c.a.y, c.b.y, k) + Math.sin(k * Math.PI) * 60 * S; return { x, y, px: x, py: y }; });
    for (let i = 0; i < 90; i++) relax(c, 1 / 60);
  }
  /** 往前算一步，返回动得最多的那个点动了多少。按时间算，不按帧数，90 帧和 120 帧的屏幕上线不会掉得更快 */
  function relax(c: Cord, dt: number): number {
    const n = c.nodes, first = n[0]!, last = n[N - 1]!, wide = Math.hypot(c.a.x - c.b.x, c.a.y - c.b.y);
    // 垂下来的深度不超过板子的下沿
    const room = Math.max(H - Math.max(c.a.y, c.b.y) - 34 * S, 20), slack = Math.min(c.slack, 1 + 2.4 * (room / Math.max(wide, 1)) ** 2);
    const rest = Math.max(wide * slack, wide + 26 * S) / (N - 1), f = 2300 * S * dt * dt;
    const drag = 0.965 ** (dt * 60) * (dt / c.dt); c.dt = dt;
    for (const p of n) { const vx = (p.x - p.px) * drag, vy = (p.y - p.py) * drag; p.px = p.x; p.py = p.y; p.x += vx; p.y += vy + f; }
    for (let k = 0; k < 22; k++) {
      first.x = c.a.x; first.y = c.a.y; last.x = c.b.x; last.y = c.b.y;
      for (let i = 1; i < N; i++) { const a = n[i - 1]!, b = n[i]!, dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, m = ((d - rest) / d) * 0.5; if (d < rest && k > 8) continue; a.x += dx * m; a.y += dy * m; b.x -= dx * m; b.y -= dy * m; }
    }
    first.x = c.a.x; first.y = c.a.y; last.x = c.b.x; last.y = c.b.y;
    return n.reduce((m, p) => Math.max(m, Math.abs(p.x - p.px), Math.abs(p.y - p.py)), 0);
  }
  function trace(c: Cord, ox = 0, oy = 0, from = 0, to = 1): void {
    const n = c.nodes, a = from * (N - 1), b = to * (N - 1), at = (v: number) => { const i = Math.min(Math.floor(v), N - 2), k = v - i; return { x: mix(n[i]!.x, n[i + 1]!.x, k) + ox, y: mix(n[i]!.y, n[i + 1]!.y, k) + oy }; };
    g.beginPath(); const s = at(a); g.moveTo(s.x, s.y);
    let q = s;
    for (let v = a + 0.5; v < b; v += 0.5) { const p = at(v); g.quadraticCurveTo(q.x, q.y, (q.x + p.x) / 2, (q.y + p.y) / 2); q = p; }
    const e = at(b); g.lineTo(e.x, e.y);
  }
  /** 走过去的那道光，头在线的哪里；没有就是 -1 */
  const glow = (c: Cord, t: number) => { const k = (t - c.pulse) / GLOW; return c.pulse >= 0 && k > 0 && k < 1 ? inOut(k) : -1; };
  function draw(t: number): void {
    dark = document.documentElement.dataset.theme === "dark"; if (cables) return cables.draw(cords.map((c) => ({ nodes: c.nodes, ends: [c.a, c.b], glow: glow(c, t) })), W, H, S, dark);
    const d = canvas.width / W; g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H); g.lineCap = "round"; g.lineJoin = "round";
    const stroke = (w: number, c: string) => { g.lineWidth = w * S; g.strokeStyle = c; g.stroke(); };
    for (const c of cords) {
      const lift = Math.max(c.a.lift, c.b.lift);
      for (const [w, o, k] of [[30, .028, 1.5], [22, .04, 1.2], [15, .07, .9]] as const) { trace(c, 5 * S * k, (13 + lift * 16) * S * k); stroke(w, `rgba(${dark ? "0,0,0" : "24,30,70"},${o * (dark ? 3 : 1)})`); }
      for (const e of [c.a, c.b]) plugShadow(e, dark);
    }
    for (const c of cords) {
      trace(c); stroke(13, "#1238B8"); trace(c, -.5 * S, -1 * S); stroke(10.6, "#2862F2"); trace(c, -1.3 * S, -2.4 * S); stroke(5.4, "#4C83FF"); trace(c, -2 * S, -3.4 * S); stroke(1.8, "rgba(190,214,255,.85)");
      const h = glow(c, t); if (h >= 0) { trace(c, -.6 * S, -1 * S, Math.max(h - 0.13, 0), Math.min(h + 0.001, 1)); stroke(5.6, "#fff"); }
      for (const e of [c.a, c.b]) plug(e);
    }
  }
  function plugShadow(e: End, dark: boolean): void { const r = 22 * S, y = e.y + (6 + e.lift * 22) * S, f = g.createRadialGradient(e.x + 3 * S, y, r * .5, e.x + 3 * S, y, r * (1.5 + e.lift * .5)); f.addColorStop(0, `rgba(${dark ? "0,0,0,.6" : "20,22,40,.34"})`); f.addColorStop(1, "rgba(20,22,40,0)"); g.fillStyle = f; g.beginPath(); g.arc(e.x, y, r * 2.2, 0, 7); g.fill(); }
  function plug(e: End): void {
    const r = (17.5 + e.lift * 2.5) * S, disc = (rad: number, fill: string | CanvasGradient, dy = 0) => { g.fillStyle = fill; g.beginPath(); g.arc(e.x, e.y + dy, rad, 0, 7); g.fill(); };
    const f = g.createLinearGradient(0, e.y - r, 0, e.y + r); f.addColorStop(0, "#5A5963"); f.addColorStop(.35, "#2A2A2F"); f.addColorStop(1, "#111114");
    disc(r, "#08080A", 2 * S); disc(r, f); disc(r * .72, "#19191C"); const k = g.createLinearGradient(0, e.y - r, 0, e.y + r); k.addColorStop(0, "#19191C"); k.addColorStop(1, "#3B3B42"); g.lineWidth = 1.2 * S; g.strokeStyle = k; g.beginPath(); g.arc(e.x, e.y, r * .72, 0, 7); g.stroke();
    disc(r * .44, "#1238B8", .8 * S); disc(r * .4, "#2862F2"); disc(r * .17, "#7FA8FF", -r * .12);
  }
  function lights(): void {
    const on = new Set<number>();
    for (const c of cords) for (const e of [c.a, c.b]) if (e.lift < 0.05 && held?.end !== e) on.add(e.jack);
    jacks.forEach((j, i) => j.classList.toggle("on", on.has(i)));
  }
  function move(e: End, to: number): void { if (e.to === to) return; e.from = e.jack; e.to = to; e.at = now; }
  /** on 为真，每根线从「你」身上拔走，插到该找的人那里；为假全插回来 */
  function connect(on: boolean): void {
    direct = on; touched = false; queue.length = 0;
    redo.textContent = (on ? redo.dataset.reset : redo.dataset.again)!;
    cords.forEach((c, i) => {
      const go = () => { move(c.a, plan[i]![0]); move(c.b, on ? c.goal : YOU); };
      if (calm.matches) { for (const [e, to] of [[c.a, plan[i]![0]], [c.b, on ? c.goal : YOU]] as const) Object.assign(e, { jack: to, from: to, to, at: -9, lift: 0 }, spots[to]); lay(c); }
      else queue.push({ at: now + 0.15 + i * (on ? 0.6 : 0.16), run: go });
    });
    if (calm.matches) { lights(); draw(0); }
  }
  function tick(t: number, dt: number): void {
    now = t; if (!spots.length || !dt) return;
    for (let i = 0; i < queue.length; i++) if (queue[i]!.at <= t) { const [q] = queue.splice(i--, 1); if (!touched) q!.run(); }
    let moving = !!held;
    for (const c of cords) for (const e of [c.a, c.b]) {
      if (held?.end === e) { e.lift += (1 - e.lift) * (1 - Math.exp(-dt * 15)); continue; }
      if (e.at <= 0) continue;
      const k = span(t, e.at, e.at + 0.8), p = inOut(k), A = spots[e.from]!, B = spots[e.to]!; moving = true;
      if (k < 1) { e.x = mix(A.x, B.x, p); e.y = mix(A.y, B.y, p) - Math.sin(p * Math.PI) * 60 * S; e.lift = Math.max(Math.sin(clamp(k * 1.15) * Math.PI), 0.06); }
      else { Object.assign(e, { jack: e.to, lift: 0, at: -9 }, B); c.pulse = t + 0.05; }
    }
    for (const c of cords) if (c.pulse > 0 && t - c.pulse > 2.6 && c.b.jack !== YOU && c.a.jack !== YOU) c.pulse = t + 0.2 * cords.indexOf(c);
    if (moving || dark !== (document.documentElement.dataset.theme === "dark")) calmFor = 0;
    if (calmFor < STILL) { calmFor = Math.max(...cords.map((c) => relax(c, dt))) < 0.03 && !moving ? calmFor + 1 : 0; lights(); lit = true; }
    const was = lit; lit = cords.some((c) => glow(c, t) >= 0); if (was || lit) draw(t);
  }

  // 首屏忙完再画，不跟它抢
  if (cables) cables.changed = () => { if (W) draw(now); };
  idle(() => { new ResizeObserver(measure).observe(desk); if (calm.matches) { measure(); connect(true); } });
  redo.addEventListener("click", () => connect(!direct || touched));
  // 往里收 1 像素：它贴着首屏的下边，挨着边也会算看得见，首屏时就白跑起来
  if (!calm.matches) new IntersectionObserver(([e]) => { if (e!.isIntersecting) stop ??= every(tick); else { stop?.(); stop = undefined; } }, { rootMargin: "-1px" }).observe(desk);

  // 自己拉线：抓起一头，插到别的孔里
  const near = (x: number, y: number, reach = 34) => { let best = reach * S, hit: { end: End; cord: Cord } | null = null; for (const cord of cords) for (const e of [cord.a, cord.b]) { const d = Math.hypot(e.x - x, e.y - y); if (d < best) { best = d; hit = { end: e, cord }; } } return hit; };
  const at = (x: number, y: number) => { const b = desk.getBoundingClientRect(); return [x - b.left, y - b.top] as const; };
  // 手指按在插头上时不让页面跟着滚
  desk.addEventListener("touchstart", (e) => { const p = e.touches[0]!; if (near(...at(p.clientX, p.clientY), 52)) e.preventDefault(); }, { passive: false });
  desk.addEventListener("pointerdown", (e) => { const h = near(...at(e.clientX, e.clientY), e.pointerType === "mouse" ? 34 : 52); if (!h || e.button) return; e.preventDefault(); touched = true; h.end.at = -9; held = h; desk.setPointerCapture(e.pointerId); desk.classList.add("is-held"); stop ??= every(tick); });
  desk.addEventListener("pointermove", (e) => { const [x, y] = at(e.clientX, e.clientY); if (held) { held.end.x = x; held.end.y = y; } desk.classList.toggle("can-grab", !!near(x, y)); });
  const drop = () => {
    if (!held) return;
    const { end: h, cord } = held, other = h === cord.a ? cord.b : cord.a; let best = Infinity, to = h.jack;
    spots.forEach((s, i) => { const d = Math.hypot(s.x - h.x, s.y - h.y); if (d < best && i !== other.jack) { best = d; to = i; } });
    Object.assign(h, { jack: to, from: to, to, lift: 0, at: -9 }, spots[to]); cord.pulse = now + 0.05; held = null; desk.classList.remove("is-held");
  };
  desk.addEventListener("pointerup", drop); desk.addEventListener("pointercancel", drop);

  let auto = false;
  return { into: hole(STORE), from: hole(ORDERS), arrive(on) { if (on && !auto) { auto = true; connect(true); } } };
}
