import { calm, cue } from "../lib/clock";

/** 按两个键：第一个说，第二个听。话从一个键帽跳到另一个 */
export default function keys(root: HTMLElement): void {
  const caps = [...root.querySelectorAll<HTMLElement>("[data-cap]")], deck = root.querySelector<HTMLElement>(".deck")!, fly = root.querySelector<HTMLElement>("[data-fly]")!, line = root.querySelector<HTMLElement>("[data-say-line]")!, hello = JSON.parse(root.dataset.hello!) as string[];
  let first: HTMLElement | null = null, turn = 0, stop: (() => void) | undefined, touched = false, said = line.textContent!;
  const spot = (c: HTMLElement) => { const a = c.getBoundingClientRect(), b = deck.getBoundingClientRect(); return { x: a.left - b.left + a.width / 2 - fly.offsetWidth / 2, y: a.top - b.top - fly.offsetHeight * 0.92 }; };
  const hold = (x: number) => Math.min(Math.max(x, -4), deck.offsetWidth - fly.offsetWidth + 4);
  function write(text: string): void { line.style.opacity = "0"; cue([0.14, () => { line.textContent = text; line.style.opacity = ""; }]); }

  function press(c: HTMLElement): void {
    // 同一个键再按一下是不说了：话收回去，屏幕上换回上一句
    if (first === c) {
      const s = spot(c), x = hold(s.x); first = null; c.classList.remove("is-on"); write(said); fly.getAnimations().forEach((a) => a.cancel());
      fly.animate([{ opacity: 1, transform: `translate(${x}px, ${s.y}px)` }, { opacity: 0, transform: `translate(${x}px, ${s.y + 24}px) scale(.3)` }], { duration: calm.matches ? 1 : 200, easing: "ease-in", fill: "both" });
      return;
    }
    if (!first) {
      stop?.(); for (const o of caps) o.classList.remove("is-on");
      first = c; c.classList.add("is-on"); fly.textContent = hello[turn % hello.length]!;
      const s = spot(c), x = hold(s.x);
      fly.getAnimations().forEach((a) => a.cancel());
      fly.animate([{ opacity: 0, transform: `translate(${x}px, ${s.y + 24}px) scale(.3)` }, { opacity: 1, transform: `translate(${x}px, ${s.y}px) scale(1)` }], { duration: calm.matches ? 1 : 340, easing: "cubic-bezier(.34,1.56,.64,1)", fill: "both" });
      write(`${c.dataset.cap}：`.replace("：", document.documentElement.lang === "en" ? ": …" : "：……"));
      return;
    }
    const from = first, a = spot(from), b = spot(c), ax = hold(a.x), bx = hold(b.x), top = Math.min(a.y, b.y) - 70; first = null;
    const text = hello[turn++ % hello.length]!; c.classList.add("is-on");
    const steps = Array.from({ length: 13 }, (_, i) => { const k = i / 12, q = 1 - k, y = q * q * a.y + 2 * q * k * top + k * k * b.y; return { opacity: 1, transform: `translate(${ax + (bx - ax) * k}px, ${y}px) rotate(${Math.sin(k * Math.PI) * (bx > ax ? 5 : -5)}deg)`, offset: k * 0.62 }; });
    fly.getAnimations().forEach((n) => n.cancel());
    fly.animate(calm.matches ? [{ opacity: 1, transform: `translate(${bx}px, ${b.y}px)` }, { opacity: 0, transform: `translate(${bx}px, ${b.y}px)` }] : [...steps, { opacity: 1, transform: `translate(${bx}px, ${b.y}px)`, offset: 0.9 }, { opacity: 0, transform: `translate(${bx}px, ${b.y + 26}px) scale(.3)`, offset: 1 }], { duration: 1500, easing: "linear", fill: "both" });
    write(said = `${from.dataset.cap} → ${c.dataset.cap}${document.documentElement.lang === "en" ? ": " : "："}${text}`);
    stop = cue([0.72, () => { from.classList.remove("is-on"); c.classList.add("is-down"); }], [0.88, () => c.classList.remove("is-down")], [1.5, () => c.classList.remove("is-on")]);
  }
  for (const c of caps) c.addEventListener("click", () => { touched = true; press(c); });
  // 看到的时候自己先按一遍，示范一下
  if (!calm.matches) new IntersectionObserver(([e], o) => {
    if (!e!.isIntersecting) return; o.disconnect();
    const [x, y] = [caps[1]!, caps[Math.min(8, caps.length - 1)]!], tap = (c: HTMLElement) => () => { if (touched) return; c.classList.add("is-down"); press(c); cue([0.13, () => c.classList.remove("is-down")]); };
    cue([0.6, tap(x)], [1.5, tap(y)]);
  }, { threshold: 0.6 }).observe(deck);
}
