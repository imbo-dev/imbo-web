import { calm, cue, every } from "../lib/clock";
import { at, FIRST, fit } from "../lib/ring";

/** 一圈会话排成的零。按一下加号多一个，别的往边上让；多少个都还是零。
    u 是在圈上的位置，p 是从加号走到圈上的进度，两样都是弹簧，连着按也接得上 */
interface One { el: HTMLElement; u: number; v: number; p: number; q: number; late: number }
/** 圈上最多站几个，再多就换掉最早的 */
const FULL = 24;

export default function price(root: HTMLElement): void {
  const zero = root.querySelector<HTMLElement>("[data-zero]")!, plus = root.querySelector<HTMLElement>("[data-plus]")!, tally = root.querySelector<HTMLElement>("[data-n]")!, faces = JSON.parse(zero.dataset.faces!) as string[];
  const ring: One[] = [...zero.querySelectorAll("img")].map((el, i) => ({ el, u: (i + 0.5) / FIRST, v: 0, p: 1, q: 0, late: 0 }));
  plus.hidden = root.querySelector<HTMLElement>("[data-press]")!.hidden = false;
  let count = FIRST, size = fit(FIRST), grow = 0, stop: (() => void) | undefined;

  const paint = () => { for (const o of ring) { const s = at(o.u); o.el.style.transform = `translate(${s.x * o.p}em, ${s.y * o.p}em) scale(${size * Math.max(o.p, 0)})`; } };
  function step(_: number, dt: number): void {
    const n = ring.length; let busy = false;
    grow += ((fit(n) - size) * 190 - grow * 23) * dt; size += grow * dt;
    ring.forEach((o, i) => {
      if ((o.late -= dt) > 0) { busy = true; return; }
      const far = (i + 0.5) / n - o.u;
      o.v += (far * 190 - o.v * 23) * dt; o.u += o.v * dt; o.q += ((1 - o.p) * 210 - o.q * 19) * dt; o.p += o.q * dt;
      busy ||= Math.abs(far) + Math.abs(o.v) + Math.abs(1 - o.p) + Math.abs(o.q) > 0.002;
    });
    paint();
    if (!busy) { stop?.(); stop = undefined; }
  }
  const run = () => { stop ??= every(step); };

  plus.addEventListener("click", () => {
    const el = document.createElement("img"); el.src = faces[count % faces.length]!; el.alt = ""; el.width = el.height = 56;
    tally.textContent = String(++count); zero.prepend(el);
    if (ring.length === FULL) { const old = ring.shift()!.el; old.animate({ opacity: 0, scale: 0.3 }, { duration: calm.matches ? 1 : 180 }).onfinish = () => old.remove(); }
    ring.push({ el, u: 1 - 0.5 / (ring.length + 1), v: 0, p: 0, q: 0, late: 0 });
    if (calm.matches) { size = fit(ring.length); ring.forEach((o, i) => { o.u = (i + 0.5) / ring.length; o.p = 1; }); paint(); } else { paint(); run(); }
  });

  // 看到的时候加号自己按一下，会话一个接一个出来站成一圈
  if (calm.matches) return;
  ring.forEach((o, i) => { o.p = 0; o.late = 0.42 + i * 0.055; }); paint();
  new IntersectionObserver(([e], o) => { if (e!.isIntersecting) { o.disconnect(); cue([0.3, () => plus.classList.add("is-pressed")], [0.46, () => plus.classList.remove("is-pressed")]); run(); } }, { threshold: 0.6 }).observe(zero);
}
