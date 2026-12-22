import { calm } from "./clock";

/** 消息进来或撤走：排版一步到位，画面上每一条从原来的地方滑过去。位移不算版面跳动，一帧帧改高度会算 */
export function slide(list: HTMLElement, change: () => void): void {
  const rows = [...list.children] as HTMLElement[], was = rows.map((e) => e.getBoundingClientRect().top);
  for (const e of rows) for (const a of e.getAnimations()) if (a.id === "slide") a.cancel();
  change();
  if (calm.matches) return;
  const now = rows.map((e) => e.getBoundingClientRect().top);
  rows.forEach((e, i) => { const d = was[i]! - now[i]!; if (Math.abs(d) > 0.5) e.animate([{ translate: `0 ${d}px` }, { translate: "0 0" }], { id: "slide", duration: 420, easing: "cubic-bezier(.22,1,.36,1)" }); });
}
