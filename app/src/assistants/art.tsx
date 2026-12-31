import type { CSSProperties } from "react"
import { Cast, Stills, type Aim } from "@/sign/cast"
import { Mark } from "@/ui/faces"
import type { Dev } from "@/ui/state"
import type { Home } from "./homes"
import yes from "./marks/yes.webp"
import yesDark from "./marks/yes-dark.webp"

// Over the steps: I and the agents on my computers face to face, and what is to be connected at the top of the arc between them;
// before one is picked, all three in a row. All done, a bubble with a tick takes its place and both are glad
// (prototype/parts/9-dot-art.js). Measured on a picture 900 wide.

/** Along the arc, but for those the tile covers. */
const DOTS = Array.from({ length: 15 }, (_, i) => (i - 7) / 7).filter((at) => Math.abs(at * 163) > 80).map((at) => [450 + at * 163, 102 + 79 * at * at])

export function TieArt({ dev, homes, done }: { dev: Dev; homes: Home[]; done?: boolean }) {
  const size = dev === "p" ? 304 : 288, k = size / 900, face = done ? "smile" : "open"
  // They look at each other with their heads hardly turned.
  const ball = (x: number) => ({ x: x * k, y: 350 * k, r: 134 * k, face, look: { x: (x + (x < 450 ? 72 : -72)) * k, y: 310 * k } }) as const
  const aim: Aim = { w: ball(233), k: ball(667), b: done ? { x: 450 * k, y: 120 * k, unit: 1.8 * k, side: -1, mark: "yes", roll: 0.12 } : undefined }
  return (
    <div className={`tie-art ${done ? "is-ok" : ""}`} style={{ width: size, height: Math.round(size * 0.6) }} aria-hidden="true">
      <Cast aim={() => aim}>
        <Stills {...aim} />
        {done && [yes, yesDark].map((src) => <img key={src} className={`tie-yes ${src === yes ? "is-l" : "is-d"}`} src={src} alt="" />)}
      </Cast>
      {homes.length === 1 && (
        <svg viewBox="0 0 900 540">
          {DOTS.map(([x, y]) => (
            <circle key={x} cx={x} cy={y} r="4.5" />
          ))}
        </svg>
      )}
      {homes.map((home, i) => (
        <span key={home.path} className="tile is-mate" style={{ "--size": "44px", left: size / 2 - 22 + (i - (homes.length - 1) / 2) * 56, top: Math.max(0, 102 * k - 22) } as CSSProperties}>
          <Mark home={home} />
        </span>
      ))}
    </div>
  )
}
