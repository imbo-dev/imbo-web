/** The picture of p95 in the canary channel, 1440 × 760. */
export function chart(): Promise<Blob> {
  const c = document.createElement("canvas"), g = c.getContext("2d")!
  Object.assign(c, { width: 1440, height: 760 })
  g.scale(4, 4)
  g.fillStyle = "#fff"
  g.fillRect(0, 0, 360, 190)
  g.font = "11px Figtree, sans-serif"
  g.strokeStyle = "#e4e6eb"
  for (const [i, n] of ["200", "150", "100", "50"].entries()) {
    g.beginPath()
    g.moveTo(34, 40 + i * 40)
    g.lineTo(348, 40 + i * 40)
    g.stroke()
    g.fillStyle = "#80848e"
    g.fillText(n, 6, 44 + i * 40)
  }
  for (const [x, s] of [[34, "13:40"], [176, "13:52"], [318, "14:04"]] as const) g.fillText(s, x, 178)
  g.fillText("灰度 25%", 196, 30)
  g.setLineDash([3, 3])
  g.strokeStyle = "#9aa0ab"
  g.beginPath()
  g.moveTo(190, 20)
  g.lineTo(190, 160)
  g.stroke()
  g.setLineDash([])
  g.strokeStyle = "#1a5fff"
  g.lineWidth = 2.2
  g.lineJoin = "round"
  g.beginPath()
  for (const y of [48, 44, 50, 42, 47, 43, 46, 45, 62, 78, 88, 93, 92, 96, 95].entries()) g.lineTo(34 + y[0] * 22.4, y[1] + 10)
  g.stroke()
  return new Promise((r) => c.toBlob((b) => r(b!), "image/png"))
}
