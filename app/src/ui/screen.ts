// iOS keeps the page's height when the keyboard comes up and scrolls the page under it; the app's own height follows what
// can be seen instead, so the box to write in stands on the keyboard.
export function watchScreen() {
  const v = window.visualViewport
  if (!v || !matchMedia("(pointer: coarse)").matches) return
  const fit = () => {
    if (v.scale > 1.01) return
    const keys = innerHeight - v.height > 120
    document.documentElement.style.setProperty("--screen", `${v.height}px`)
    document.documentElement.classList.toggle("has-keys", keys)
    scrollTo(0, 0)
    if (keys) document.activeElement?.scrollIntoView({ block: "nearest" })
  }
  v.addEventListener("resize", fit)
  fit()
  if (!CSS.supports("-webkit-touch-callout", "none")) return
  // Safari then pushes the page up as if the box still stood where it was tapped. Only a box focused from here can be
  // told not to: its caret is where it was last, or at the end. In a box that has it, a tap moves it as ever.
  addEventListener("mousedown", (e) => {
    const box = e.target
    if (box === document.activeElement || !(box instanceof HTMLInputElement || box instanceof HTMLTextAreaElement)) return
    e.preventDefault()
    box.focus({ preventScroll: true })
    if (box.selectionEnd === 0) box.setSelectionRange(box.value.length, box.value.length)
  })
  // Focused in another way, it is pushed all the same, and comes back.
  v.addEventListener("scroll", () => v.scale <= 1.01 && scrollY > 0 && scrollTo(0, 0))
}
