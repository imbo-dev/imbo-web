/** 每一页都要的：顶栏的收放、复制安装命令 */
const top = document.querySelector<HTMLElement>("[data-top]")!;
let last = scrollY;
const move = () => {
  const y = scrollY;
  top.toggleAttribute("data-away", y > innerHeight * 0.6);
  if (Math.abs(y - last) > 6) { top.toggleAttribute("data-gone", y > last && y > innerHeight * 0.5); last = y; }
};
addEventListener("scroll", move, { passive: true });
move();

document.addEventListener("click", (e) => {
  const b = (e.target as Element).closest<HTMLElement>("[data-copy]");
  if (!b) return;
  const label = b.querySelector("span"), was = label?.textContent, name = b.getAttribute("aria-label");
  navigator.clipboard.writeText(b.dataset.copy!).then(() => {
    if (b.classList.contains("is-done")) return;
    b.classList.add("is-done"); if (label) label.textContent = b.dataset.done!; else b.setAttribute("aria-label", b.dataset.done!);
    setTimeout(() => { b.classList.remove("is-done"); if (label) label.textContent = was!; else if (name) b.setAttribute("aria-label", name); }, 1800);
  });
});
export {};
