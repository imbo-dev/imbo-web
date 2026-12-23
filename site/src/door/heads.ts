import { Crowd, actor } from "../gl/crowd";

export type Mood = "wait" | "look" | "sleep" | "sad";
/** 守在中间那张图两边的两个头：读的时候东张西望，读到了看着中间，邀请用不了就睡着，连不上网就难过。
    没有显卡或「减少动态效果」时返回空函数，页面留在静态图上 */
export default function heads(stage: HTMLElement): (mood: Mood) => void {
  const spots = [...stage.querySelectorAll<HTMLElement>("[data-head]")], crowd = Crowd.create(stage.querySelector("canvas")!, stage);
  if (!crowd) return () => {};
  crowd.actors = spots.map((h) => actor({ ink: h.dataset.head === "ink" }));
  let mood: Mood = "wait", glad = false;
  const measure = () => {
    crowd.measure();
    const mid = crowd.at(stage).x;
    spots.forEach((h, i) => { const p = crowd.at(h), a = crowd.actors[i]!; Object.assign(a, { x: p.x, y: p.y, r: p.w / 2 }); if (mood === "look") a.look = { x: mid, y: p.y - p.w * 0.06 }; });
  };
  const pose = (next: Mood) => {
    if (next === "look" && mood !== "look") for (const a of crowd.actors) a.hit = crowd.t;
    mood = next;
    for (const a of crowd.actors) Object.assign(a, { awake: mood === "sleep" ? 0 : 1, sad: mood === "sad" ? 1 : 0, joy: glad && mood === "look" ? 1 : 0, rise: mood === "sleep" ? -0.05 : 0, look: null });
    measure();
  };
  pose("wait"); new ResizeObserver(measure).observe(stage);
  // 手放到要按的那颗键上，两个头跟着高兴
  const keys = stage.parentElement!, feel = (on: boolean) => (e: Event) => { if ((e.target as Element).closest(".door-k .key:not(.is-plain)") && glad !== on) { glad = on; pose(mood); } };
  for (const t of ["pointerover", "focusin"]) keys.addEventListener(t, feel(true)); for (const t of ["pointerout", "focusout"]) keys.addEventListener(t, feel(false));
  return pose;
}
