/**
 * Keeps `--lane` on the root at the width a scrolling pane's scrollbar gutter takes on this machine, none where
 * scrollbars float over the content. `.scroll-pane` makes `--edge` of it (index.css).
 */
export function watchLane() {
  const probe = document.createElement("div")
  probe.className = "scroll-pane"
  probe.style.cssText = "position:fixed;top:0;left:0;width:100px;height:0;visibility:hidden;pointer-events:none"
  document.body.append(probe)
  const measure = () => document.documentElement.style.setProperty("--lane", `${probe.offsetWidth - probe.clientWidth}px`)
  measure()
  new ResizeObserver(measure).observe(probe)
}
