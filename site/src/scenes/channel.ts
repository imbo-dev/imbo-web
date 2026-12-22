import { Crowd, actor, bubble, drop, type Drop } from "../gl/crowd";
import { calm, cue } from "../lib/clock";

/** 频道：一条消息只落到在听的那几个头上，它们醒着，其余接着睡 */
export default function channel(root: HTMLElement): void {
  const ears = [...root.querySelectorAll<HTMLElement>("[data-ear]")], boxes = ears.map((e) => e.querySelector("input")!), counts = JSON.parse(root.dataset.counts!) as string[];
  const count = root.querySelector<HTMLElement>("[data-count]")!, send = root.querySelector<HTMLElement>("[data-send]")!, post = root.querySelector<HTMLElement>(".post")!;
  const crowd = Crowd.create(root.querySelector("canvas")!, () => { root.dataset.live = ""; });
  const list = () => innerWidth <= 760;
  let stop: (() => void) | undefined, sent = false;
  const heard = () => boxes.flatMap((b, i) => (b.checked ? [i] : []));

  /** 醒着的探高一点，睡着的往下沉 */
  const mood = (i: number) => { const a = crowd?.actors[i]; if (!a) return; const on = boxes[i]!.checked; a.awake = on ? 1 : 0; a.rise = list() ? 0 : on ? 0.06 : -0.2; };
  function measure(): void {
    crowd!.measure();
    ears.forEach((e, i) => { const p = crowd!.at(e.querySelector("[data-head]")!), a = crowd!.actors[i]!; Object.assign(a, { x: p.x, y: list() ? p.y : p.y - (boxes[i]!.checked ? 0 : (p.w / 2) * 0.24), r: p.w / 2 }); });
  }
  if (crowd) {
    crowd.actors = ears.map((e, i) => actor({ ink: "ink" in e.dataset, awake: boxes[i]!.checked ? 1 : 0, rise: list() ? 0 : boxes[i]!.checked ? 0.06 : -0.2 }));
    measure(); new ResizeObserver(measure).observe(root);
  }

  function say(): void {
    stop?.(); sent = true;
    const to = heard(), all = crowd?.actors ?? [];
    ears.forEach((e) => e.classList.remove("is-said")); for (const a of all) a.joy = 0;
    post.classList.add("is-sent");
    if (!crowd) { for (const i of to) ears[i]!.classList.add("is-said"); post.classList.remove("is-sent"); return; }
    const from = crowd.at(send), size = list() ? 40 : ears[0]!.offsetWidth * 0.46;
    const go: { d: Drop; i: number; at: number }[] = to.map((i, n) => ({ d: { b: bubble({ show: 0 }) }, i, at: crowd.t + 0.05 + n * 0.11 }));
    crowd.drops = go.map((g) => g.d);
    crowd.before = (t) => {
      let near: { x: number; y: number } | null = null;
      for (const g of go) { const a = all[g.i]!, k = Math.min((t - g.at) / 0.95, 1); if (k >= 0) drop(g.d.b, from, { x: a.x, y: a.y - a.r * (list() ? 0.2 : 0.95) }, k, size, list() ? 0.1 : 0.16); if (k >= 1 && a.hit < g.at) { a.hit = t; a.joy = 1; } if (k > 0 && k < 1) a.look = { x: g.d.b.x, y: g.d.b.y }; else a.look = null; near ??= k > 0 && k < 1 ? g.d.b : null; }
    };
    stop = cue(
      [0.9, () => post.classList.remove("is-sent")],
      ...to.flatMap((i, n): [number, () => void][] => [[1.55 + n * 0.32, () => { all[i]!.joy = 0; ears[i]!.classList.add("is-said"); all[i]!.hit = crowd.t; }]]),
    );
  }

  boxes.forEach((b, i) => b.addEventListener("change", () => { mood(i); measureOne(i); ears[i]!.classList.remove("is-said"); count.textContent = counts[heard().length]!; }));
  const measureOne = (i: number) => { const a = crowd?.actors[i]; if (a) a.hit = crowd!.t; };
  send.addEventListener("click", say);
  if (calm.matches) { for (const i of heard()) ears[i]!.classList.add("is-said"); return; }
  new IntersectionObserver(([e], o) => { if (e!.isIntersecting) { o.disconnect(); if (!sent) cue([0.7, () => { if (!sent) { send.classList.add("is-pressed"); say(); } }], [0.95, () => send.classList.remove("is-pressed")]); } }, { threshold: list() ? 0.5 : 0.75 }).observe(root.querySelector(".crowd")!);
}
