import { calm, cue, once } from "../lib/clock";

type Spot = { x: number; y: number };
/** 是哪种芯片只有 Chromium 说得出来。别的浏览器里，Mac 一律当 Apple 芯片，Windows 一律当 x86_64 */
const chip = (navigator as { userAgentData?: { getHighEntropyValues(hints: string[]): Promise<{ architecture?: string }> } }).userAgentData;
/** 等页面画完第一屏再动手 */
const loaded = new Promise<void>((go) => { if (document.readyState === "complete") go(); else addEventListener("load", () => setTimeout(go, 60), { once: true }); });

/** 下载页。没有脚本时每颗键照样能点，这里只管三件：一到就下、按完接着说什么、两个头看哪里 */
export default function download(root: HTMLElement): void {
  const { os, inside } = document.documentElement.dataset, browser = inside === undefined, $ = <T extends Element = HTMLElement>(q: string) => root.querySelector<T>(q)!;
  const caps = $("[data-caps]"), copy = $(".is-field button"), code = $(".is-field code"), send = $("[data-send]"), notes = [...root.querySelectorAll<HTMLElement>("[data-note]")];
  const heads = loaded.then(() => (calm.matches ? undefined : pair(root, caps, os !== "ios" && os !== "android"))).catch(() => undefined);
  const say = (id: string) => { for (const n of notes) n.hidden = n.dataset.note !== id; };
  /** 手机上那一行在屏幕外面，滚到看得见为止 */
  const tell = (id: string) => { say(id); notes[0]!.parentElement!.scrollIntoView({ block: "nearest", behavior: calm.matches ? "auto" : "smooth" }); };
  let intel = false;

  const url = new URL(location.href), want = url.searchParams.get("get");
  // 先把参数去掉，刷新、后退、转给别人都不会再下一次。聊天软件里留着它，换到浏览器里打开就接着下
  if (want && browser) { url.searchParams.delete("get"); history.replaceState(null, "", url); }
  void Promise.all([os === "mac" || os === "win" ? chip?.getHighEntropyValues(["architecture"]).catch(() => undefined) : undefined, loaded]).then(([about]) => {
    intel = os === "mac" && about?.architecture === "x86";
    const win = root.querySelector<HTMLAnchorElement>("a[data-arm]"); if (win && about?.architecture === "arm") win.href = win.dataset.arm!;
    if (intel) { say("intel"); copy.closest(".dl-c")!.classList.add("is-hint"); return; }
    // 网址写着给 Mac 的，在别的设备上打开就不下
    if (!want || want !== os || !browser) return;
    const a = root.querySelector<HTMLAnchorElement>(`[data-cap=${want}] a[data-file=auto]`); if (!a) return;
    tell(want); void heads.then((cheer) => cheer?.(true));
    // 用看不见的框去下：GitHub 连不上时，人还留在这一页，看得到「再按一次」
    root.append(Object.assign(document.createElement("iframe"), { src: a.href, hidden: true }));
  });

  caps.addEventListener("click", (e) => {
    const key = (e.target as Element).closest<HTMLElement>("a, button"); if (!key) return;
    const id = key.closest<HTMLElement>("[data-cap]")!.dataset.cap!, file = key.dataset.file !== undefined;
    void heads.then((cheer) => cheer?.(file));
    if (file && browser) tell(intel && id === "mac" ? "intel" : id);
    // 复制归 top.ts 管。剪贴板不让写的时候替他选中，按一下快捷键就能拿走
    if (key === copy) setTimeout(() => { if (copy.classList.contains("is-done")) tell(id); else getSelection()?.selectAllChildren(code); }, 400);
  });
  // 命令能选中，所以盖在键的上面；只是点一下、没选字的，还是当按了键
  code.addEventListener("click", () => { if (getSelection()?.isCollapsed) copy.click(); });

  if ("share" in navigator) send.addEventListener("click", () => { void navigator.share({ url: send.dataset.send }).catch(() => undefined); });
  else send.dataset.copy = send.dataset.send;

  const drag = $("[data-drag]"); once(drag, () => drag.classList.add("is-on"), { threshold: 0.6 });
}

/** 两个头：鼠标或焦点到了哪颗键就看哪颗。返回的函数让它们弹一下、眯眼笑；下的是文件的话再往右上角看一会儿，电脑上的浏览器把下载放在那里 */
async function pair(root: HTMLElement, caps: HTMLElement, desk: boolean): Promise<((file: boolean) => void) | undefined> {
  const { Crowd, actor } = await import("../gl/crowd"), canvas = root.querySelector("canvas")!, slots = [...root.querySelectorAll<HTMLElement>("[data-head]")], crowd = Crowd.create(canvas, root);
  if (!crowd) return;
  crowd.actors = slots.map((s) => actor({ ink: s.dataset.head === "ink" }));
  const measure = () => { crowd.measure(); slots.forEach((s, i) => { const p = crowd.at(s); Object.assign(crowd.actors[i]!, { x: p.x, y: p.y, r: p.w / 2 }); }); };
  measure(); new ResizeObserver(measure).observe(root);
  // 往上冒的时候画布也跟着动，停稳再量一次，不然看鼠标会看偏
  canvas.parentElement!.addEventListener("animationend", measure, { once: true });

  let key: Spot | null = null, sky: Spot | null = null, stop: (() => void) | undefined;
  const look = (e: Event) => { const li = (e.target as Element).closest("[data-cap]"); key = li && crowd.at(li); }, away = () => { key = null; };
  caps.addEventListener("pointerover", look); caps.addEventListener("focusin", look); caps.addEventListener("pointerleave", away); caps.addEventListener("focusout", away);
  // 键盘挡着下半张脸，越往下看就越往上探，眼睛才一直露在外面。手机上头顶就是字，看得不那么低，也少探一点
  const phone = matchMedia("(max-width: 760px)");
  crowd.before = () => {
    const [low, high] = phone.matches ? [0.3, 0.16] : [9, 1], to = sky ?? key;
    for (const a of crowd.actors) { a.look = to && { x: to.x, y: Math.min(to.y, a.y + a.r * low) }; a.rise = Math.min(high, a.joy * 0.14 + Math.max(0, -a.now.pitch) * 0.8); }
  };
  const hop = (i: number) => () => Object.assign(crowd.actors[i]!, { hit: crowd.t, joy: 1 });
  return (file) => {
    stop?.(); sky = null;
    stop = cue([0, hop(0)], [0.08, hop(1)], [0.95, () => {
      for (const a of crowd.actors) a.joy = 0;
      if (file && desk) { const c = canvas.getBoundingClientRect(); sky = { x: innerWidth - c.left - 60, y: -c.top - 40 }; }
    }], [2.95, () => { sky = null; }]);
  };
}
