import { calm, cue } from "../lib/clock";
import { hug } from "../lib/hug";
import { slide } from "../lib/slide";

/** 聊天窗口。那句话落进来以后，窗口接着把这段对话演完；访客也能自己打一句 */
export function chat(root: HTMLElement): { slot: HTMLElement; land(on: boolean): void } {
  const get = (id: string) => root.querySelector<HTMLElement>(`[data-m="${id}"]`)!, answer = get("answer"), done = get("done"), typing = get("typing");
  const msgs = root.querySelector<HTMLElement>("[data-msgs]")!;
  let stop: (() => void) | undefined;
  const show = (el: HTMLElement, on = true) => el.toggleAttribute("data-wait", !on);
  /** 谁在输入：接着说话的是谁，三个点就在谁的头像旁边。不写就是没人在输入 */
  const seats = [...typing.querySelectorAll<HTMLElement>("[data-by]")];
  const type = (by?: string) => { if (by) { typing.classList.toggle("is-right", by === "storefront"); for (const s of seats) s.hidden = s.dataset.by !== by; } show(typing, !!by); };
  const settle = () => { delete root.dataset.hold; root.classList.remove("is-new"); show(answer); show(done); type(); };

  const said = (b: HTMLElement) => b.querySelector<HTMLElement>(".said")!;
  new ResizeObserver(() => hug([...msgs.querySelectorAll<HTMLElement>(".bubble:not(:has(.diff))")], said)).observe(msgs);

  /** 气泡到了，或者往回滚又飞走了 */
  function land(on: boolean): void {
    stop?.();
    if (calm.matches) return settle();
    if (!on) return slide(msgs, () => { root.dataset.hold = ""; root.classList.remove("is-new"); show(answer, false); show(done, false); type(); });
    void msgs.offsetHeight;
    delete root.dataset.hold; root.classList.add("is-new");
    stop = cue(
      [0.4, () => root.classList.remove("is-new")], [1.0, () => slide(msgs, () => type("orders"))], [2.5, () => slide(msgs, () => { type(); show(answer); })],
      [4.4, () => slide(msgs, () => type("storefront"))], [5.8, () => slide(msgs, () => { type(); show(done); })],
    );
  }

  const form = root.querySelector<HTMLFormElement>("[data-comp]")!, input = form.querySelector("input")!, echo = JSON.parse(root.dataset.echo!) as string[];
  let turn = 0;
  const add = (text: string, by: "me" | "lin") => {
    const m = root.querySelector<HTMLTemplateElement>(`[data-tpl="${by}"]`)!.content.firstElementChild!.cloneNode(true) as HTMLElement, b = m.querySelector<HTMLElement>(".bubble")!;
    said(b).textContent = text; m.dataset.wait = ""; msgs.insertBefore(m, typing); hug([b], said); void m.offsetHeight; slide(msgs, () => { type(); show(m); });
  };
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = input.value.trim(); if (!text) { input.focus(); return; }
    stop?.(); settle(); input.value = ""; add(text, "me");
    stop = cue([0.7, () => slide(msgs, () => type("lin"))], [1.9, () => { add(echo[Math.min(turn++, echo.length - 1)]!, "lin"); }]);
  });
  return { slot: root.querySelector<HTMLElement>("[data-slot]")!, land };
}
