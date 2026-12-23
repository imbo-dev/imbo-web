/** 全站动画共用一个时钟。地址带 ?rec 时由外面一帧一帧推着走，用来录像。 */
type Tick = (t: number, dt: number) => void;
declare global { interface Window { __step?: (t: number) => void } }

const rec = new URLSearchParams(location.search).has("rec");
const ticks = new Set<Tick>();
let last = 0, running = false;

function run(t: number): void {
  const dt = Math.min(Math.max(t - last, 0), 1 / 20);
  last = t;
  for (const f of ticks) f(t, dt);
}
function loop(ms: number): void {
  if (!ticks.size) { running = false; return; }
  run(ms / 1000);
  requestAnimationFrame(loop);
}

/** 每帧叫一次，返回停下的函数 */
export function every(f: Tick): () => void {
  ticks.add(f);
  if (!running && !rec) { running = true; last = performance.now() / 1000; requestAnimationFrame(loop); }
  return () => ticks.delete(f);
}

if (rec) {
  const born = new WeakMap<Animation, number>();
  window.__step = (t) => {
    run(t);
    for (const a of document.getAnimations()) {
      const { target, pseudoElement } = a.effect as KeyframeEffect;
      // 样式里还让它停着的，等放开了再从头推
      if (!(a.timeline instanceof DocumentTimeline) || (target && getComputedStyle(target, pseudoElement).animationPlayState.startsWith("paused"))) continue;
      if (!born.has(a)) { born.set(a, t); a.pause(); }
      const ms = (t - born.get(a)!) * 1000;
      if (ms < Number(a.effect!.getComputedTiming().endTime)) a.currentTime = ms; else a.finish();
    }
  };
}

/** 等浏览器空下来再做。一件一次，不把几件重活挤在同一个任务里 */
export const idle = (f: () => void): void => { if ("requestIdleCallback" in window) requestIdleCallback(f, { timeout: 600 }); else setTimeout(f, 50); };

/** 盯着一个元素进没进视口。主线程忙时，「没到」和「到了」会攒成一批送来，最后一条才是现在的样子 */
export function sight(el: Element, see: (e: IntersectionObserverEntry) => void, how?: IntersectionObserverInit): IntersectionObserver {
  const eye = new IntersectionObserver((es) => see(es.at(-1)!), how); eye.observe(el); return eye;
}
/** 第一次进视口时做一次 */
export function once(el: Element, then: () => void, how?: IntersectionObserverInit): void {
  const eye = sight(el, (e) => { if (e.isIntersecting) { eye.disconnect(); then(); } }, how);
}

/** 一串按秒排好的动作，返回取消 */
export function cue(...steps: [number, () => void][]): () => void {
  let from = -1, i = 0;
  const stop = every((t) => {
    if (from < 0) from = t;
    while (i < steps.length && t - from >= steps[i]![0]) steps[i++]![1]();
    if (i >= steps.length) stop();
  });
  return stop;
}

export const calm = matchMedia("(prefers-reduced-motion: reduce)");
export const clamp = (v: number, a = 0, b = 1): number => Math.min(Math.max(v, a), b);
export const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
/** t 从 a 走到 b 的进度 */
export const span = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
export const smooth = (k: number): number => k * k * (3 - 2 * k);
export const out = (k: number): number => 1 - (1 - k) ** 4;
export const inOut = (k: number): number => (k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2);
/** 弹簧从 0 到 1，t 是秒；response 越小越快，damping 小于 1 会冲过头 */
export function spring(t: number, response = 0.5, damping = 0.68): number {
  if (t <= 0) return 0;
  const w = (2 * Math.PI) / response, wd = w * Math.sqrt(1 - damping * damping);
  return 1 - Math.exp(-damping * w * t) * (Math.cos(wd * t) + ((damping * w) / wd) * Math.sin(wd * t));
}
