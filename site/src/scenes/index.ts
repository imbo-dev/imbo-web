import { calm } from "../lib/clock";

/** 31 个会话：先满屋子散着，看到这一屏时各归各位；之后能筛、能搜、能展开 */
export default function index(root: HTMLElement): void {
  const rows = [...root.querySelectorAll<HTMLElement>("[data-sess]")], projects = [...root.querySelectorAll<HTMLElement>("[data-proj]")];
  const find = root.querySelector<HTMLInputElement>("[data-find]")!, tabs = [...root.querySelectorAll<HTMLElement>("[data-tab]")], none = root.querySelector<HTMLElement>("[data-none]")!, cols = root.querySelector<HTMLElement>("[data-cols]")!;
  let tab = "all";
  const open = new Set<HTMLElement>();

  function show(): void {
    const q = find.value.trim().toLowerCase(), free = q === "" && tab === "all"; let any = false;
    for (const p of projects) {
      const inName = q !== "" && p.dataset.proj!.toLowerCase().includes(q); let left = 0;
      for (const r of p.querySelectorAll<HTMLElement>("[data-sess]")) {
        const name = r.dataset.sess!, at = q ? name.toLowerCase().indexOf(q) : -1, idle = r.dataset.state === "idle";
        const on = (tab === "all" || r.dataset.state === tab) && (q === "" || at >= 0 || inName) && (!free || !idle || open.has(p));
        r.toggleAttribute("data-hide", !on); if (on) left++;
        const b = r.querySelector("b")!;
        if (at >= 0) { const m = document.createElement("mark"); m.textContent = name.slice(at, at + q.length); b.replaceChildren(name.slice(0, at), m, name.slice(at + q.length)); } else if (b.firstElementChild) b.textContent = name;
      }
      p.hidden = left === 0; any ||= left > 0;
      const more = p.querySelector<HTMLElement>("[data-more]"); if (more) more.hidden = !free;
    }
    none.hidden = any;
  }
  find.addEventListener("input", show);
  for (const t of tabs) t.addEventListener("click", () => { tab = t.dataset.tab!; for (const o of tabs) o.setAttribute("aria-pressed", String(o === t)); show(); });
  for (const p of projects) p.querySelector("[data-more]")?.addEventListener("click", (e) => {
    const b = e.currentTarget as HTMLElement, on = !open.has(p); if (on) open.add(p); else open.delete(p);
    b.setAttribute("aria-expanded", String(on)); b.querySelector("span")!.textContent = (on ? b.dataset.fold : b.dataset.open)!; show();
  });

  // 开场。手机上一屏放不下，直接是收好的样子
  if (calm.matches || innerWidth <= 760) return;
  let seed = 7; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const box = cols.getBoundingClientRect(), W = box.width, H = Math.max(box.height, 420);
  const spot = (i: number) => { const n = rows.length, c = i % 7, r = Math.floor(i / 7), lanes = Math.ceil(n / 7); return { x: ((c + 0.12 + rand() * 0.6) / 7) * W * 0.94, y: ((r + rand() * 0.8) / lanes) * (H + 60) - 90, a: (rand() - 0.5) * 26 }; };
  const jobs: { el: HTMLElement; from: string; to: string; gone: boolean }[] = [];
  rows.forEach((r, i) => {
    const s = spot((i * 13) % rows.length), hidden = r.hasAttribute("data-hide"), face = r.querySelector(".face")!;
    if (hidden) {
      const el = document.createElement("span"), more = r.closest("[data-proj]")!.querySelector("[data-more]")!.getBoundingClientRect();
      el.className = "swarm"; el.setAttribute("aria-hidden", "true"); el.append(face.cloneNode(true), r.dataset.sess!); cols.append(el);
      jobs.push({ el, from: `translate(${s.x}px, ${s.y}px) rotate(${s.a}deg)`, to: `translate(${more.left - box.left}px, ${more.top - box.top - 6}px) scale(.35)`, gone: true });
    } else { const el = r.firstElementChild as HTMLElement, b = el.getBoundingClientRect(); jobs.push({ el, from: `translate(${s.x - (b.left - box.left)}px, ${s.y - (b.top - box.top)}px) rotate(${s.a}deg)`, to: "none", gone: false }); }
  });
  for (const j of jobs) j.el.style.transform = j.from;
  root.classList.add("is-messy");
  const go = () => { root.classList.remove("is-messy"); jobs.forEach((j, i) => {
    const run = j.el.animate([{ transform: j.from, opacity: 1 }, ...(j.gone ? [{ opacity: 1, offset: 0.72 }] : []), { transform: j.to, opacity: j.gone ? 0 : 1 }], { duration: 950 + (i % 5) * 50, delay: 420 + i * 24, easing: "cubic-bezier(.6,0,.12,1)", fill: "both" });
    run.onfinish = () => { if (j.gone) j.el.remove(); else { j.el.style.transform = ""; run.cancel(); } };
  }); };
  new IntersectionObserver(([e], o) => { if (e!.isIntersecting) { o.disconnect(); go(); } }, { rootMargin: "0px 0px -36% 0px" }).observe(cols);
}
