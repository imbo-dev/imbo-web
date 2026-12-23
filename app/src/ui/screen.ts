// iOS keeps the page's height when the keyboard comes up and scrolls the page under it; the app's own height follows what
// can be seen instead, so the box to write in stands on the keyboard.
export function watchScreen() {
  const v = window.visualViewport
  if (!v || !matchMedia("(pointer: coarse)").matches) return
  const fit = () => {
    if (v.scale > 1.01) return
    document.documentElement.style.setProperty("--screen", `${v.height}px`)
    document.documentElement.classList.toggle("has-keys", innerHeight - v.height > 120)
    scrollTo(0, 0)
  }
  v.addEventListener("resize", fit)
  fit()
}
