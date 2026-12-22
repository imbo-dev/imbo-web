import { links } from "../config/links";
import { Crowd, actor } from "../gl/crowd";
import { Stage, bubble } from "../gl/stage";
import { calm } from "../lib/clock";

/** 收尾：满屏一只气泡，下面的黑头就是页脚 */
export default function end(root: HTMLElement): void {
  const foot = root.querySelector<HTMLElement>(".foot")!, head = foot.querySelector("[data-head]")!, big = root.querySelector<HTMLElement>("[data-big]")!, sheet = big.querySelector("canvas")!;
  const crowd = Crowd.create(foot.querySelector("canvas")!, () => { root.dataset.live = ""; });
  if (crowd) {
    const me = actor({ ink: true, rise: 0 }); crowd.actors = [me];
    // 抬头看着大气泡；鼠标往哪边走，眼睛跟到哪边
    let mx = 0; addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") mx = e.clientX / innerWidth - 0.4; }, { passive: true });
    crowd.before = (t) => { me.look = { x: me.x + me.r * (0.75 + mx * 1.6 + 0.12 * Math.sin(t * 0.5)), y: me.y - me.r * 0.72 }; };
    const measure = () => { crowd.measure(); const p = crowd.at(head); Object.assign(me, { x: p.x, y: p.y, r: p.w / 2 }); crowd.lamp = bubble({ x: p.x + p.w * 0.5, y: p.y - p.w * 0.84, unit: p.w / 74 }); };
    measure(); new ResizeObserver(measure).observe(root);
  }

  // 大气泡只在尺寸变了的时候画一次，之后不占显卡
  const stage = calm.matches ? null : Stage.create(sheet); let queued = 0;
  const paint = () => {
    if (!stage) return; if (!stage.ready()) { queued = requestAnimationFrame(paint); return; }
    const w = big.offsetWidth, h = big.offsetHeight, unit = parseFloat(getComputedStyle(big).borderTopLeftRadius) / 27, side = Math.ceil(unit * 34), below = Math.ceil(unit * 62), d = Math.min(devicePixelRatio, 2);
    Object.assign(sheet.style, { left: `${-side}px`, top: `${-side}px`, width: `${w + side * 2}px`, height: `${h + side + below}px` });
    stage.resize(w + side * 2, h + side + below, d); stage.begin();
    stage.draw([], bubble({ x: side + w / 2, y: side + h / 2, unit, hw: w / 2 / unit, hh: h / 2 / unit, dots: 0, side: -1 }), { dark: document.documentElement.dataset.theme === "dark" ? 1 : 0, shade: 0.7 });
    big.dataset.live = "";
  };
  if (stage) { const again = () => { cancelAnimationFrame(queued); queued = requestAnimationFrame(paint); }; new ResizeObserver(again).observe(big); matchMedia("(prefers-color-scheme: dark)").addEventListener("change", again); }

  // 在线会话数：取不到、或者数目太小，就不显示
  const now = root.querySelector<HTMLElement>("[data-now]")!;
  fetch(links.stats, { signal: AbortSignal.timeout(6000) }).then((r) => r.json()).then((d: { sessions_live?: number }) => { const n = d.sessions_live; if (typeof n === "number" && n > 1) { now.textContent = root.dataset.liveOne!.replace("{n}", n.toLocaleString("en-US")); now.hidden = false; } }).catch(() => {});
}
