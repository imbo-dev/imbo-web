import { Crowd, actor, type Actor } from "../gl/crowd";
import { calm, cue } from "../lib/clock";
import { hug } from "../lib/hug";
import { slide } from "../lib/slide";

/** 两台手机：左边等你点头，右边等你开工。扒在后面的头跟着你的答案变脸 */
export default function phone(root: HTMLElement): void {
  const holds = [...root.querySelectorAll<HTMLElement>("[data-head]")], crowd = Crowd.create(root.querySelector<HTMLCanvasElement>(":scope > canvas")!, root);
  const [white, ink] = crowd ? (crowd.actors = [actor({ rise: 0.12 }), actor({ ink: true, dark: 1, awake: 0, rise: -0.16 })]) : [];
  if (crowd) { const measure = () => { crowd.measure(); holds.forEach((h, i) => { const p = crowd.at(h); Object.assign(crowd.actors[i]!, { x: p.x, y: p.y, r: p.w / 2 }); }); }; measure(); new ResizeObserver(measure).observe(root); }

  const ask = root.querySelector<HTMLElement>("[data-ask]")!, get = (q: string, at = ask) => at.querySelector<HTMLElement>(q)!;
  const typing = get("[data-typing]"), reply = get("[data-reply]"), did = get("[data-did]");
  const said = (b: HTMLElement) => b.querySelector<HTMLElement>(".said")!, snug = () => hug([...root.querySelectorAll<HTMLElement>(".bubble")], said); new ResizeObserver(snug).observe(ask);
  const set = (a: Actor | undefined, o: Partial<Actor>) => { if (a) Object.assign(a, o); };
  // 变脸的时候往前上方看。鼠标多半还停在按钮上，低头看它，眼睛就全藏到手机后面了
  const ahead = (a: Actor) => ({ x: a.x, y: a.y - a.r * 0.7 });
  let stop: (() => void) | undefined; const plain = () => set(white, { face: undefined, joy: 0, rise: 0.12, chin: 0, look: null });
  const answer = (yes: boolean) => {
    const pick = (e: HTMLElement) => (yes ? e.dataset.yesText : e.dataset.noText)!, soon = calm.matches ? 0 : 1;
    ask.dataset.state = yes ? "yes" : "no"; did.textContent = pick(did); said(get(".bubble", reply)).textContent = pick(reply); snug();
    stop?.(); plain(); set(white, yes ? { joy: 1, rise: 0.24, hit: crowd?.t, look: white && ahead(white) } : { face: "refused", chin: 0.35 });
    // 不同意：先愣一下，再趴下去。趴下时才往上探，眼睛不沉到手机后面，头顶也不碰上面的字；叹完一口气收回来
    stop = cue([soon * 0.35, () => { if (white?.face) white.rise = 0.4; }], [soon * 0.5, () => slide(typing.parentElement!, () => typing.removeAttribute("data-wait"))], [soon * 1.7, () => slide(typing.parentElement!, () => { typing.dataset.wait = ""; reply.removeAttribute("data-wait"); })], [yes ? 2.6 : 3.6, plain]);
    get("[data-again]").focus({ preventScroll: true });
  };
  get("[data-yes]").addEventListener("click", () => answer(true));
  get("[data-no]").addEventListener("click", () => answer(false));
  get("[data-again]").addEventListener("click", () => { stop?.(); plain(); ask.dataset.state = "ask"; typing.dataset.wait = ""; reply.dataset.wait = ""; did.textContent = ""; get("[data-yes]").focus({ preventScroll: true }); });

  const start = root.querySelector<HTMLElement>("[data-start]")!, go = get("[data-go]", start), label = go.querySelector("span")!, first = label.textContent!;
  for (const g of start.querySelectorAll<HTMLElement>(".pick")) g.addEventListener("click", (e) => { const b = (e.target as Element).closest("button"); if (b) for (const o of g.children) o.setAttribute("aria-pressed", String(o === b)); });
  const run = get("[data-run]", start), note = get(".note", start), went = get(".run-s", start), chosen = (n: number) => start.querySelectorAll(".pick")[n]!.querySelector('[aria-pressed="true"]')!.textContent!.trim();
  const wentText = went.textContent!, noteText = note.textContent!; let smile: (() => void) | undefined;
  // 换了电脑或文件夹，下面那行小字和开工后的状态跟着变
  start.addEventListener("click", () => { went.textContent = wentText.replace("build-box", chosen(1)); note.textContent = noteText.replace("/srv/ledger", start.querySelectorAll(".pick")[2]!.lastElementChild!.getAttribute("aria-pressed") === "true" ? "~" : `/srv/${chosen(2)}`); });
  go.addEventListener("click", () => {
    const on = start.dataset.state !== "on"; start.dataset.state = on ? "on" : "off"; root.classList.toggle("is-on", on); run.setAttribute("aria-hidden", String(!on));
    label.textContent = on ? go.dataset.again! : first;
    smile?.(); smile = undefined; if (!ink) return;
    set(ink, on ? { awake: 1, face: "wake", rise: 0.12, look: ahead(ink) } : { awake: 0, face: undefined, rise: -0.16, look: null, hit: crowd!.t });
    // 等两只眼都睁开了再高兴
    if (on) smile = cue([2.4, () => { ink.face = "done"; }], [4.4, () => set(ink, { face: undefined, rise: 0.2, look: null })]);
  });
}
