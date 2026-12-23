import { Crowd, actor } from "../gl/crowd";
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
  let stop: (() => void) | undefined; const plain = () => { if (white) { white.joy = white.sad = 0; white.rise = 0.12; } };
  const answer = (yes: boolean) => {
    const pick = (e: HTMLElement) => (yes ? e.dataset.yesText : e.dataset.noText)!;
    ask.dataset.state = yes ? "yes" : "no"; did.textContent = pick(did); said(get(".bubble", reply)).textContent = pick(reply); snug();
    if (white) { white.hit = crowd!.t; white.joy = yes ? 1 : 0; white.sad = yes ? 0 : 1; white.rise = yes ? 0.24 : -0.06; }
    stop?.(); stop = cue([calm.matches ? 0 : 0.5, () => slide(typing.parentElement!, () => typing.removeAttribute("data-wait"))], [calm.matches ? 0 : 1.7, () => slide(typing.parentElement!, () => { typing.dataset.wait = ""; reply.removeAttribute("data-wait"); })], [2.6, plain]);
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
    if (ink) { ink.awake = on ? 1 : 0; ink.rise = on ? 0.2 : -0.16; ink.hit = crowd!.t; ink.joy = 0; smile?.(); smile = on ? cue([0.9, () => { ink.joy = 1; }], [1.9, () => { ink.joy = 0; }]) : undefined; }
  });
}
