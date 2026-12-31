/** 使用指南：点了封面才取录像。没有脚本时封面就是一条指到录像的链接 */
export default function guide(root: HTMLElement): void {
  const fold = root.querySelector<HTMLDetailsElement>("[data-fold]")!, wide = matchMedia("(min-width: 1000px)");
  wide.addEventListener("change", () => { fold.open = wide.matches; });
  root.addEventListener("click", (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>("[data-film]");
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    const img = a.querySelector("img")!, v = document.createElement("video");
    v.width = img.width; v.height = img.height; v.style.aspectRatio = `${img.getAttribute("width")} / ${img.getAttribute("height")}`;
    v.poster = img.currentSrc; v.src = document.documentElement.dataset.theme === "dark" ? a.dataset.night! : a.dataset.film!;
    v.controls = v.muted = v.playsInline = true; v.setAttribute("aria-label", img.alt);
    a.replaceWith(v); v.focus({ preventScroll: true }); void v.play().catch(() => {});
  });
}
