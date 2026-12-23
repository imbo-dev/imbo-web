import { Crowd, actor } from "../gl/crowd";

/** 找不到的页：两个头在睡觉，墨黑的冒着 Z。鼠标靠近或点一下就醒，没人理了接着睡 */
export default function lost(root: HTMLElement): void {
  const heads = [...root.querySelectorAll<HTMLElement>("[data-head]")], crowd = Crowd.create(root.querySelector("canvas")!, root);
  if (!crowd) return;
  // 墨黑的待得低，屏幕底边会切掉它闭着的眼睛，所以抬着一点下巴
  crowd.actors = heads.map((h) => { const ink = h.dataset.head === "ink"; return actor({ ink, awake: 0, rise: -0.06, chin: ink ? 0.12 : 0 }); });
  const measure = () => { crowd.measure(); heads.forEach((h, i) => { const p = crowd.at(h); Object.assign(crowd.actors[i]!, { x: p.x, y: p.y, r: p.w / 2 }); }); };
  measure(); new ResizeObserver(measure).observe(root);
  /** 各醒到几点 */
  const until = heads.map(() => Infinity);
  const poke = (e: PointerEvent) => heads.forEach((h, i) => {
    const b = h.getBoundingClientRect(), a = crowd.actors[i]!, far = Math.hypot(e.clientX - b.left - b.width / 2, e.clientY - b.top - b.height / 2) / (b.width / 2);
    if (far < (e.type === "pointerdown" ? 9 : 1.5)) { if (a.awake === 0) { a.awake = 1; a.rise = 0.12; a.face = "wake"; } until[i] = crowd.t + 3.4; }
  });
  addEventListener("pointermove", poke, { passive: true }); addEventListener("pointerdown", poke, { passive: true });
  crowd.before = (t) => crowd.actors.forEach((a, i) => {
    // 静态图上没有 Z，换成画布以后过一会儿再冒
    if (until[i] === Infinity) until[i] = t + 0.6;
    if (t > until[i]!) { a.awake = 0; a.rise = -0.06; a.face = a.ink ? "sleep" : undefined; }
  });
}
