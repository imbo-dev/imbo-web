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
      p.hidden = !free && left === 0; any ||= !p.hidden;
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

  // 开场：31 个图标散了一地，分不清谁是谁；各归各位之后名字才出来
  if (calm.matches) return;
  let seed = 11; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647, n = rows.length;
  const face = (r: HTMLElement) => r.querySelector<HTMLElement>(".tile")!, size = face(rows[0]!).offsetWidth, W = cols.offsetWidth, H = Math.min(Math.max(cols.offsetHeight, 420), innerHeight * 0.76);
  // 一行放几个、从哪开始都不一样，不然看着像一张歪了的表
  const deep = Math.max(Math.round(Math.sqrt((n * H) / W)), 1), cell = H / deep, big = Math.min((Math.min(cell, (W * deep) / n) / size) * 0.86, 1.8), spots: string[] = [];
  for (let k = 0, left = n; k < deep; k++) {
    const many = Math.round(left / (deep - k)) + (k < deep - 1 ? (k % 2 ? 1 : -1) : 0), w = W / many; left -= many;
    for (let i = 0; i < many; i++) spots.push(`translate(${(i + 0.5 + (rand() - 0.5) * 0.62) * w - size / 2}px, ${(k + 0.5 + (rand() - 0.5) * 0.7) * cell - size / 2}px) rotate(${(rand() - 0.5) * 80}deg) scale(${big * (0.9 + rand() * 0.2)})`);
  }
  const jobs = rows.map((r, i) => {
    const el = document.createElement("span"), from = spots[(i * 13) % n]!;
    el.className = "swarm"; el.setAttribute("aria-hidden", "true"); el.append(face(r).cloneNode(true)); el.style.transform = from; cols.append(el);
    return { r, el, from };
  });
  root.classList.add("is-messy");
  const go = () => {
    const box = cols.getBoundingClientRect(), to = jobs.map(({ r }) => { const gone = r.hasAttribute("data-hide"), at = (gone ? r.closest("[data-proj]")!.querySelector("[data-more]")! : face(r)).getBoundingClientRect(); return { gone, end: `translate(${at.left - box.left}px, ${at.top - box.top}px)${gone ? " scale(.3)" : ""}` }; });
    root.classList.remove("is-messy");
    jobs.forEach(({ r, el, from }, i) => {
      const { gone, end } = to[i]!; r.classList.add("is-late");
      el.animate([{ transform: from, opacity: 1 }, ...(gone ? [{ opacity: 1, offset: 0.76 }] : []), { transform: end, opacity: gone ? 0 : 1 }], { duration: 900 + (i % 5) * 50, delay: 380 + i * 22, easing: "cubic-bezier(.6,0,.12,1)", fill: "both" }).onfinish = () => { el.remove(); r.classList.remove("is-late"); };
    });
  };
  new IntersectionObserver(([e], o) => { if (e!.isIntersecting) { o.disconnect(); go(); } }, { rootMargin: "0px 0px -36% 0px" }).observe(cols);
}
