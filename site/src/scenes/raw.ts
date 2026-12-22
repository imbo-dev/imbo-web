import { calm, cue } from "../lib/clock";
import { hug } from "../lib/hug";

/** 开头是首屏见过的那只蓝气泡。返回的函数让它从左往右褪掉，露出 agent 收到的原文，再往下露出后面的规矩 */
function peel(box: HTMLElement): () => void {
  const body = box.querySelector<HTMLElement>(".body")!, skin = document.createElement("div");
  skin.className = "skin ln l you on"; skin.ariaHidden = "true"; skin.innerHTML = '<div class="st"><div class="blob"><p class="tx"></p></div><i class="tip"></i></div>';
  const said = skin.querySelector("p")!; said.textContent = body.textContent; box.append(skin); box.dataset.peel = "";
  let from = 0, to = 0;
  /** 气泡里的字和原文那句对齐 */
  const place = () => {
    const css = getComputedStyle(body), size = parseFloat(css.fontSize), at = box.getBoundingClientRect(), b = body.getBoundingClientRect(); skin.style.setProperty("--u", `${size / 6}px`); hug([said.parentElement!], () => said);
    const s = skin.getBoundingClientRect(), p = said.getBoundingClientRect(); from = Math.max(b.left + parseFloat(css.paddingLeft) - at.left - (p.left - s.left), 6 - at.left); to = Math.max(at.width, from + s.width);
    skin.style.left = `${from}px`; skin.style.top = `${b.top + b.height / 2 - at.top - (p.top - s.top + p.height / 2)}px`;
    for (const [k, v] of [["--x", from], ["--l", from], ["--cut", b.bottom - at.top]] as const) box.style.setProperty(k, `${v}px`);
  };
  place(); addEventListener("resize", place);
  return () => {
    place(); removeEventListener("resize", place);
    const x = `calc(${to}px + var(--soft))`;
    box.animate([{ "--x": `${from}px`, "--y": "5%", easing: "cubic-bezier(.45,0,.5,1)" }, { "--y": "5%", offset: 0.5, easing: "cubic-bezier(.3,.4,.4,1)" }, { "--x": x, offset: 0.66 }, { "--x": x, "--y": "125%" }] as Keyframe[], { duration: 1900, delay: 400, fill: "both" })
      .onfinish = (e) => { skin.remove(); delete box.dataset.peel; (e.currentTarget as Animation).cancel(); };
  };
}

/** 原文和批注：看到时依次点亮一遍，之后点哪条亮哪条 */
export default function raw(root: HTMLElement): void {
  const notes = [...root.querySelectorAll<HTMLElement>("[data-note]")], marks = [...root.querySelectorAll<HTMLElement>("[data-of]")]; let stop: (() => void) | undefined;
  const lit = (n: number) => { for (const e of notes) e.setAttribute("aria-pressed", String(+e.dataset.note! === n)); for (const m of marks) m.classList.toggle("is-lit", +m.dataset.of! === n); };
  for (const e of notes) { const n = +e.dataset.note!, on = () => { stop?.(); lit(n); }; e.addEventListener("click", on); e.addEventListener("pointerenter", (p) => { if (p.pointerType === "mouse") on(); }); }
  if (calm.matches) { lit(0); return; }
  // 滚过来时已经在眼前就不演了，免得看着原文又变回气泡
  const text = root.querySelector<HTMLElement>(".raw-t")!, play = text.getBoundingClientRect().top > innerHeight ? peel(text.parentElement!) : null, from = play ? 2.5 : 0.5;
  new IntersectionObserver(([e], o) => { if (e!.isIntersecting) { o.disconnect(); play?.(); stop = cue(...notes.map((_, i): [number, () => void] => [from + i * 1.3, () => lit(i)]), [from + notes.length * 1.3, () => lit(0)]); } }, { rootMargin: "0px 0px -30%" }).observe(text);
}
