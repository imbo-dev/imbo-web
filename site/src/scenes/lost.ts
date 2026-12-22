import { Crowd, actor } from "../gl/crowd";

/** 找不到的页：两个头在睡觉。鼠标靠近或点一下就醒，没人理了接着睡 */
export default function lost(root: HTMLElement): void {
  const heads = [...root.querySelectorAll<HTMLElement>("[data-head]")], crowd = Crowd.create(root.querySelector("canvas")!, () => { root.dataset.live = ""; });
  if (!crowd) return;
  crowd.actors = heads.map((h) => actor({ ink: h.dataset.head === "ink", awake: 0, rise: -0.06 }));
  const measure = () => { crowd.measure(); heads.forEach((h, i) => { const p = crowd.at(h); Object.assign(crowd.actors[i]!, { x: p.x, y: p.y, r: p.w / 2 }); }); };
  measure(); new ResizeObserver(measure).observe(root);
  const until = [0, 0];
  const poke = (e: PointerEvent) => heads.forEach((h, i) => {
    const b = h.getBoundingClientRect(), a = crowd.actors[i]!, far = Math.hypot(e.clientX - b.left - b.width / 2, e.clientY - b.top - b.height / 2) / (b.width / 2);
    if (far < (e.type === "pointerdown" ? 9 : 1.5)) { if (a.awake === 0) { a.awake = 1; a.rise = 0.12; a.hit = crowd.t; } until[i] = crowd.t + 2.6; }
  });
  addEventListener("pointermove", poke, { passive: true }); addEventListener("pointerdown", poke, { passive: true });
  crowd.before = (t) => crowd.actors.forEach((a, i) => { if (a.awake && t > until[i]!) { a.awake = 0; a.rise = -0.06; } });
}
