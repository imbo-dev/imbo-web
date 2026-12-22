import { hug } from "../lib/hug";

/** 话题：左边的大数字数着你划过了多少条；到底翻成 1 */
export default function thread(root: HTMLElement): void {
  const said = [...root.querySelectorAll<HTMLElement>("[data-said]")], turn = root.querySelector<HTMLElement>("[data-turn]")!, [tens, ones] = [...root.querySelectorAll<HTMLElement>(".odo")] as [HTMLElement, HTMLElement];
  const word = root.querySelector<HTMLElement>("[data-of-word]")!;
  let tops: number[] = [], edge = 0, now = -1, narrow = false;
  const bubbles = [...root.querySelectorAll<HTMLElement>(".tm .bubble")];
  const measure = () => { hug(bubbles, (b) => b.querySelector<HTMLElement>(".said")!); tops = said.map((e) => e.getBoundingClientRect().top + scrollY); edge = turn.getBoundingClientRect().top + scrollY; narrow = innerWidth <= 760; move(); };
  function move(): void {
    const line = scrollY + innerHeight * (narrow ? 0.72 : 0.62), n = !narrow && edge < scrollY + innerHeight * 0.5 ? 1 : Math.max(tops.filter((y) => y < line).length, 1);
    if (n === now) return; now = n;
    ones.style.setProperty("--n", String(n % 10)); tens.style.setProperty("--n", String(Math.floor(n / 10))); tens.classList.toggle("is-off", n < 10); word.textContent = (n === 1 ? word.dataset.one : word.dataset.many)!;
  }
  new ResizeObserver(() => requestAnimationFrame(measure)).observe(root);
  addEventListener("scroll", move, { passive: true });
}
