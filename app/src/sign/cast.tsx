import { useEffect, useRef, type ReactNode } from "react"
import { themeOf, useUi } from "@/ui/state"
import doneDark from "@/brand/scenes/done-dark.webp"
import done from "@/brand/scenes/done.webp"
import emptyDark from "@/brand/scenes/empty-dark.webp"
import empty from "@/brand/scenes/empty.webp"
import offlineDark from "@/brand/scenes/offline-dark.webp"
import offline from "@/brand/scenes/offline.webp"

// The two characters, the white one for people and the ink one for agents. A still picture stands in for them until they
// can be drawn, and for good without a graphics card.

export type Spot = { x: number; y: number }
export type Face = "open" | "smile" | "sleep" | "ghost"
/** Where one of them stands, in pixels of the canvas. `look`: at that spot, or at the other; none, it looks about. One more `hop` and it hops, one more `no` and it shakes its head. */
export type Ball = Spot & { r: number; face?: Face; look?: Spot | "other"; hop?: number; no?: number; show?: number }
/** The bubble over one of them; `side`: where its tail is. */
export type Say = Spot & { unit: number; side?: -1 | 1; dots?: 0 | 1 }
/** `w` the white one, `k` the ink one. */
export type Aim = { w?: Ball; k?: Ball; b?: Say }

/** `aim`: where they are on a canvas this big; asked every frame. Under it, what stands in for them. */
export function Cast({ aim, children }: { aim: (w: number, h: number) => Aim; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), dark = themeOf(useUi()) === "dark" ? 1 : 0, now = useRef({ aim, dark })
  useEffect(() => {
    now.current = { aim, dark }
  })
  useEffect(() => {
    let drop: (() => void) | null | undefined, off = false
    void import("./gl/act").then(({ act }) => {
      if (off) return
      drop = act(box.current!.querySelector("canvas")!, (w, h) => now.current.aim(w, h), () => now.current.dark, () => delete box.current?.dataset.flat)
    })
    return () => ((off = true), drop?.())
  }, [])
  return (
    <div className="cast" ref={box} data-flat="" aria-hidden="true">
      <canvas key="c" />
      {children}
    </div>
  )
}

const SCENE = { open: [empty, emptyDark], ghost: [empty, emptyDark], smile: [done, doneDark], sleep: [offline, offlineDark] } satisfies Record<Face, string[]>
/** One of them, cut out of the picture of both. */
export const Still = ({ who, at: { x, y, r, face = "open", show = 1 } }: { who: "w" | "k"; at: Ball }) => (
  <div className={`pw-ball is-${who}`} style={{ transform: `translate(${x}px, ${y}px) scale(${r / 100})`, opacity: show * (face === "ghost" ? 0.34 : 1) }}>
    {SCENE[face].map((src, i) => (
      <img key={i} className={i ? "is-d" : "is-l"} src={src} alt="" />
    ))}
  </div>
)
export const Stills = ({ w, k }: Aim) => (
  <>
    {k && <Still who="k" at={k} />}
    {w && <Still who="w" at={w} />}
  </>
)

/** Face to face, over a page with nothing on it yet. */
const PAIR: Aim = { w: { x: 107, y: 92, r: 52, look: "other" }, k: { x: 219, y: 92, r: 52, look: "other" } }
/** The same beside the list of a wide window. */
const SEAT: Aim = { w: { x: 113, y: 100, r: 54, look: "other" }, k: { x: 287, y: 100, r: 54, look: "other" } }
export const Pair = ({ wide }: { wide?: boolean }) => (
  <div className={wide ? "seat-stage" : "pw-stage"}>
    <Cast aim={() => (wide ? SEAT : PAIR)}>
      {wide ? (
        <div className="cast-still">
          <img className="is-l" src={empty} alt="" />
          <img className="is-d" src={emptyDark} alt="" />
        </div>
      ) : (
        <Stills {...PAIR} />
      )}
    </Cast>
  </div>
)
