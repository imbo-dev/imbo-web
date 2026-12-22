import { calm, cue } from "../lib/clock";

/** 原文和批注：看到时依次点亮一遍，之后点哪条亮哪条 */
export default function raw(root: HTMLElement): void {
  const notes = [...root.querySelectorAll<HTMLElement>("[data-note]")], marks = [...root.querySelectorAll<HTMLElement>("[data-of]")]; let stop: (() => void) | undefined;
  const lit = (n: number) => { for (const e of notes) e.setAttribute("aria-pressed", String(+e.dataset.note! === n)); for (const m of marks) m.classList.toggle("is-lit", +m.dataset.of! === n); };
  for (const e of notes) { const n = +e.dataset.note!, on = () => { stop?.(); lit(n); }; e.addEventListener("click", on); e.addEventListener("pointerenter", (p) => { if (p.pointerType === "mouse") on(); }); }
  if (calm.matches) { lit(0); return; }
  new IntersectionObserver(([e], o) => { if (e!.isIntersecting) { o.disconnect(); stop = cue(...notes.map((_, i): [number, () => void] => [0.5 + i * 1.3, () => lit(i)]), [0.5 + notes.length * 1.3, () => lit(0)]); } }, { threshold: 0.7 }).observe(root.querySelector(".raw-t")!);
}
