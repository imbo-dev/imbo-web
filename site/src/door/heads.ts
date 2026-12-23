import { Crowd, actor } from "../gl/crowd";
import type { Face } from "../gl/faces";
import { cue } from "../lib/clock";

export type Mood = "wait" | "look" | "copied" | "sorry" | "lost" | "cut";
/** 这时候白的、墨黑的各演什么，没写的就是平常的样子 */
const FACE: Partial<Record<Mood, [Face?, Face?]>> = { sorry: ["sorry", "sorry"], lost: [undefined, "lost"], cut: [undefined, "cut"] };
/** 守在中间那张图两边的两个头：读的时候东张西望，读到了看着中间；链接复制好了，白的眨一下眼。邀请过期或被收回，两个都抱歉；没有这个邀请，墨黑的拿放大镜找；连不上，墨黑的断线。
    没有显卡或「减少动态效果」时返回空函数，页面留在静态图上 */
export default function heads(stage: HTMLElement): (mood: Mood) => void {
  const spots = [...stage.querySelectorAll<HTMLElement>("[data-head]")], crowd = Crowd.create(stage.querySelector("canvas")!, stage);
  if (!crowd) return () => {};
  crowd.actors = spots.map((h) => actor({ ink: h.dataset.head === "ink" }));
  let mood: Mood = "wait", glad = false, wink = false, stop: (() => void) | undefined;
  const measure = () => {
    crowd.measure();
    const mid = crowd.at(stage).x, watch = mood === "look" || mood === "copied";
    spots.forEach((h, i) => { const p = crowd.at(h); Object.assign(crowd.actors[i]!, { x: p.x, y: p.y, r: p.w / 2, look: watch ? { x: mid, y: p.y - p.w * 0.06 } : null }); });
  };
  const pose = () => {
    for (const a of crowd.actors) { a.face = wink && !a.ink ? "wink" : FACE[mood]?.[+a.ink]; a.joy = mood === "copied" || (glad && mood === "look") ? 1 : 0; }
    measure();
  };
  pose(); new ResizeObserver(measure).observe(stage);
  // 手放到要按的那颗键上，两个头跟着高兴
  const keys = stage.parentElement!, feel = (on: boolean) => (e: Event) => { if ((e.target as Element).closest(".door-k .key:not(.is-plain)") && glad !== on) { glad = on; pose(); } };
  for (const t of ["pointerover", "focusin"]) keys.addEventListener(t, feel(true)); for (const t of ["pointerout", "focusout"]) keys.addEventListener(t, feel(false));
  return (next) => {
    if (next === "look" && mood !== "look") for (const a of crowd.actors) a.hit = crowd.t;
    mood = next; stop?.(); wink = mood === "copied"; if (wink) stop = cue([2, () => { wink = false; pose(); }]);
    pose();
  };
}
