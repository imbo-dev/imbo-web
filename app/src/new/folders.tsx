import { Fragment, useEffect, useState } from "react"
import { ChevronRight, Folder as Icon, Search } from "lucide-react"
import type { Device, Folder, Folders } from "@/data/contract"
import { ApiError, messageOf } from "@/data/layer"
import { foldersOn } from "@/data/store"
import { t } from "@/i18n"
import { B, Bones, Failed, Ghost } from "@/ui/bits"
import { I } from "@/ui/icons"

// The folders on a computer of mine, looked at from here (prototype/parts/6-folders.js): found by name, or walked level by
// level.

const HOME = "~"
/** How long typing has to stop before the search goes out, and how long a level takes before it says what may hold it up. */
const SETTLE = 180
const SLOW = 1500

/** Why a computer didn't do what was asked of it. */
export function whyNot(e: unknown, computer: string) {
  if (!(e instanceof ApiError)) return messageOf(e)
  if (e.reason === "missing") return t("This folder is gone")
  if (e.reason === "permission") return t("macOS hasn't let Imbo see this folder. It may be asking on the computer.")
  if (e.type === "/errors/body-invalid") return t("Messages are 1 to 32,000 characters.")
  if (e.status === 403) return t("{computer} doesn't allow new sessions from elsewhere. Turn it on at that computer.", { computer })
  if (e.status === 503) return t("{computer} didn't answer. Try again in a moment.", { computer })
  return messageOf(e)
}

/** `from`: the level it starts at. `count`: how many sessions are in the project of a folder. */
export function Browse({ on, from, count, onPick }: { on: Device; from?: string; count: (key: string) => number; onPick: (f: Folder) => void }) {
  const [q, setQ] = useState(""), word = q.trim()
  const [at, setAt] = useState(from)
  const [tries, setTries] = useState(0)
  const [now, setNow] = useState<{ word: string; list?: Folders; error?: string }>()
  const [wait, setWait] = useState<"" | "short" | "long">("short")
  useEffect(() => {
    // What comes back after something else was asked for is dropped.
    let live = true
    setWait("short")
    const ask = () =>
      foldersOn(on.id, word ? { find: word } : at === HOME ? {} : { path: at })
        .then((list) => live && list && setNow({ word, list }), (e) => {
          if (!live) return
          // A folder that was used can be in one that isn't shown.
          if (!word && from && at === from && at !== HOME) return setAt(HOME)
          setNow({ word, error: whyNot(e, on.name) })
        })
        .finally(() => live && (clearTimeout(slow), setWait("")))
    const timer = setTimeout(ask, word ? SETTLE : 0), slow = setTimeout(() => setWait("long"), SLOW)
    return () => {
      live = false
      clearTimeout(timer)
      clearTimeout(slow)
    }
  }, [on.id, on.name, word, at, tries])

  const go = (path: string) => (setQ(""), setAt(path))
  // Without a key no session can be opened in it: it only leads on.
  const take = (f: Folder) => (f.key ? onPick(f) : go(f.path))
  const list = now?.list, rows = list?.folders ?? []
  const steps = (at ?? list?.at ?? HOME).split("/").map((name, i, all) => ({ name, path: all.slice(0, i + 1).join("/") })).filter((x) => x.name)
  return (
    <div className="dirs">
      <label className="well focus-ring is-field">
        <I of={Search} size={16} />
        <input
          placeholder={t("Find a folder on {computer}", { computer: on.name })}
          aria-label={t("Find a folder")}
          value={q}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.nativeEvent.isComposing) return
            e.preventDefault()
            if (word && now?.word === word && rows.length) take(rows[0])
          }}
        />
      </label>
      <nav className="crumbs" aria-label={t("Folder path")}>
        {word ? (
          <span role="status">{now?.word === word && list && t("{n} found", { n: rows.length })}</span>
        ) : (
          steps.map(({ name, path }, i) => (
            <Fragment key={path}>
              {i > 0 && <I of={ChevronRight} size={13} />}
              <B aria-current={i === steps.length - 1 ? "page" : undefined} title={name} onClick={() => go(path)}>
                {name === HOME ? t("Home") : name}
              </B>
            </Fragment>
          ))
        )}
      </nav>
      <div className="finder-l" aria-busy={!!wait && !!now}>
        {!now && <Bones kind="list" n={4} />}
        {now?.error && <Failed why={now.error} again={() => setTries(tries + 1)} />}
        {rows.map((f) => {
          const n = f.key ? count(f.key) : 0
          return (
            <div className="dir-r" key={f.path}>
              <B cls="pk" title={f.path} onClick={() => take(f)}>
                <I of={Icon} size={18} />
                <b>{f.name}</b>
                <small>{now!.word ? f.path.split("/").slice(0, -1).join("/") : n === 1 ? t("1 session") : n > 1 && t("{n} sessions", { n })}</small>
              </B>
              {f.has_more && (
                <Ghost xs label={t("Open {name}", { name: f.name })} onClick={() => go(f.path)}>
                  <I of={ChevronRight} size={16} />
                </Ghost>
              )}
            </div>
          )
        })}
        {list && !rows.length && <p className="mem-none">{now!.word ? t("No folder named “{word}” on {computer}.", { computer: on.name, word: now!.word }) : t("No folders in here.")}</p>}
        {list?.more && <p className="mem-none">{now!.word ? t("Too many to list them all. Type a little more.") : t("Too many to list them all. Search by name above.")}</p>}
      </div>
      {wait === "long" && !word && on.platform.startsWith("macos") && <p className="mem-none is-in">{t("macOS asks once before showing Desktop, Documents or Downloads. Press “Allow”.")}</p>}
    </div>
  )
}
