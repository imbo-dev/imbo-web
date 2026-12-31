import { createContext, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"
import { themeOf, useUi } from "@/ui/state"
import type { Id } from "./gl/faces"

// The two characters, the white one for people and the ink one for agents. A still picture stands in for them until they
// can be drawn, and for good without a graphics card.

export type Spot = { x: number; y: number }
/** Its expression; `ghost`: open eyes, hardly there. */
export type Face = Id | "ghost"
/** Where one of them stands, in pixels of the canvas. `look`: at that spot, or at the other; none, it looks about. One more `hop` and it hops, one more `no` and it shakes its head. */
export type Ball = Spot & { r: number; face?: Face; look?: Spot | "other"; hop?: number; no?: number; show?: number }
/** The bubble over one of them; `side`: where its tail is; `mark`: a tick in it instead of the three dots; `roll`: how far it leans, in radians. */
export type Say = Spot & { unit: number; side?: -1 | 1; dots?: 0 | 1; mark?: "yes"; roll?: number }
/** `w` the white one, `k` the ink one. */
export type Aim = { w?: Ball; k?: Ball; b?: Say }

/** There is no card to draw them with, or no connection to fetch how: the still pictures are what stays. */
const Flat = createContext(false)

/** `aim`: where they are on a canvas this big; asked every frame. Under it, what stands in for them. */
export function Cast({ aim, children }: { aim: (w: number, h: number) => Aim; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), dark = themeOf(useUi()) === "dark" ? 1 : 0, now = useRef({ aim, dark }), [flat, setFlat] = useState<boolean>()
  useEffect(() => {
    now.current = { aim, dark }
  })
  useEffect(() => {
    let drop: (() => void) | null | undefined, off = false
    void import("./gl/act").then(({ act }) => {
      if (off) return
      drop = act(box.current!.querySelector("canvas")!, (w, h) => now.current.aim(w, h), () => now.current.dark, () => (delete box.current?.dataset.flat, setFlat(false)))
      if (!drop) setFlat(true)
    }, () => off || setFlat(true))
    return () => ((off = true), drop?.())
  }, [])
  return (
    <div className="cast" ref={box} data-flat="" aria-hidden="true">
      <canvas key="c" />
      {flat !== false && <Flat value={!!flat}>{children}</Flat>}
    </div>
  )
}

/** A picture for every expression, of both of them side by side, each in the middle of its own half (scripts/stills.mjs). */
const PICS = import.meta.glob<string>("./stills/*.webp", { eager: true, query: "?url", import: "default" })
/** One of them, cut out of the picture of both. */
function Still({ who, at: { x, y, r, face = "open", show = 1 } }: { who: "w" | "k"; at: Ball }) {
  // One that is about to wave is seen to begin once it is drawn: until then it stands as ever.
  const greets = !useContext(Flat) && (face === "hello" || face === "bye"), pic = greets || face === "ghost" ? "open" : face
  return (
    <div className={`still is-${who}`} style={{ "--x": x, "--y": y, "--r": r, opacity: show * (face === "ghost" ? 0.34 : 1) } as CSSProperties}>
      {["", "-dark"].map((d) => PICS[`./stills/${pic}${d}.webp`] && <img key={d} className={d ? "is-d" : "is-l"} src={PICS[`./stills/${pic}${d}.webp`]} alt="" onError={(e) => void (e.currentTarget.style.visibility = "hidden")} />)}
    </div>
  )
}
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
      <Stills {...(wide ? SEAT : PAIR)} />
    </Cast>
  </div>
)

/**
 * One of them alone in a small place, `size` wide and high, a little to the side of what it holds, if anything. It is drawn an eighth
 * further out all round (web-cast.css), which its shadow and what jumps need.
 */
export function Head({ who, face, size }: { who: "w" | "k"; face: "open" | "lost" | "warn"; size: number }) {
  const out = size / 8, alone = face === "open"
  const aim: Aim = { [who]: { x: out + size * (alone ? 0.5 : who === "w" ? 0.395 : 0.605), y: out + size * (alone ? 0.5 : face === "lost" ? 0.48 : 0.6), r: size * 0.36, face } }
  return (
    <div className="cast-head" style={{ width: size, height: size }}>
      <Cast aim={() => aim}>
        <Stills {...aim} />
      </Cast>
    </div>
  )
}
