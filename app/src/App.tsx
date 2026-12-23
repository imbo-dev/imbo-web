import { useEffect } from "react"
import { AdminPage } from "@/admin/admin"
import { unpick } from "@/chat/pick"
import { isHere, subjectOf } from "@/chat/subject"
import { boot, chatHere, conversationOf, dataOf, getState, onStarted, useStore, type State } from "@/data/store"
import { useLanguage } from "@/i18n"
import { groupPath, navigate, parentOf, placeOf, talkPath, usePath, type Place } from "@/lib/router"
import { Desk } from "@/shell/desk"
import { Mobile } from "@/shell/phone"
import { Sign } from "@/sign/sign"
import { Failed } from "@/ui/bits"
import { Toast } from "@/ui/frame"
import { Ground } from "@/ui/move"
import { ON_PHONES } from "@/shell/sheets"
import { closeMenu, closeSheet, getUi, setUi, shutSet, themeOf, useDev, useUi, type Dev, type Ui } from "@/ui/state"

/** Where the links of Imbo 1.x go now. */
const MOVED: [RegExp, string][] = [
  [/^\/account\/blocks$/, "/settings/blocked"],
  [/^\/account\/?$/, "/settings"],
  [/^\/contacts\/(\d+)\/chat$/, "/chats/p$1"],
  [/^\/register$/, "/login"],
]

/** What the sign-in interrupted, if it is one of ours. */
function nextPage(search: string) {
  const next = new URLSearchParams(search).get("next")
  return next?.startsWith("/") && !next.startsWith("//") ? next : "/"
}

/** The one left open in `at`, unless it is gone by now. */
function leftIn(s: State, u: Ui, at: "sessions" | "chats") {
  const path = u.last[at], key = path && placeOf(path)?.key
  if (!key) return undefined
  const found = subjectOf(s, key)
  return found === "gone" || (isHere(found) && found.c && s.removed[found.c.id] !== undefined) ? undefined : path
}

/** Where this address should be instead: a page that needs signing in, an old link, a chat that lives somewhere else. */
function aim(s: State, u: Ui, dev: Dev, path: string, search: string): string | undefined {
  const old = MOVED.find(([from]) => from.test(path))
  if (old) return path.replace(...old) + (old[1] === "/login" ? search : "")
  const here = path + search
  // An invite says who it is from before anyone signs in.
  if (!s.account) return path === "/login" || path.startsWith("/i/") ? undefined : path === "/" ? "/login" : `/login?next=${encodeURIComponent(here)}`
  if (s.isNew) return path === "/welcome" ? undefined : `/welcome?next=${encodeURIComponent(path === "/login" ? nextPage(search) : here)}`
  if (path === "/login" || path === "/welcome") return nextPage(search)
  if (/^\/(i|admin)(\/|$)/.test(path)) return undefined
  const at = placeOf(path)
  if (path === "/" || !at) return dev === "p" ? "/sessions" : (u.last.main ?? "/sessions")
  if (at.key || at.set || at.page || at.person !== undefined) {
    const found = at.tab === "chats" && at.key ? subjectOf(s, at.key) : undefined
    if (!found || !isHere(found)) return undefined
    const c = found.born === undefined ? found.c : conversationOf(s, found.born)
    const home = c && c.id > 0 ? talkPath(c) + (at.who ? "/who" : "") : path
    return home === path ? undefined : home
  }
  return dev === "d" && (at.tab === "sessions" || at.tab === "chats") ? leftIn(s, u, at.tab) : undefined
}

/** The address after all of that; an old link can take two steps. */
function settled(s: State, u: Ui, dev: Dev, path: string, search: string) {
  let at = path + search
  for (let n = 0; n < 4; n++) {
    const { pathname, search } = new URL(at, location.origin), to = aim(s, u, dev, pathname, search)
    if (!to || to === at) break
    at = to
  }
  return at
}

/** Escape closes one thing at a time, the last that was opened. */
function escape(u: Ui, at: Place | undefined) {
  if (u.menu) closeMenu()
  else if (u.palette !== null) setUi({ palette: null })
  else if (u.view) setUi({ view: null })
  else if (u.sheet) closeSheet()
  else if (at?.set && getState().account) shutSet()
  else if (u.pick) unpick()
  else if (u.seek) setUi({ seek: null })
  else if (at?.topic) navigate(parentOf(location.pathname))
  else return false
  return true
}

/** The app itself, on the layout that fits. */
function Home({ s, u, dev, path }: { s: State; u: Ui; dev: Dev; path: string }) {
  const at = placeOf(path)!, before = u.last.main ? placeOf(u.last.main) : undefined
  if (dev === "p") return <Mobile s={s} u={u} dev={dev} path={path} />
  if (!at.set) return <Desk s={s} u={u} dev={dev} at={at} />
  // Settings lie over what was open; a group's over that group.
  const mine = at.tab === "me", behind = before && (mine || before.group === at.group) ? before : placeOf(mine ? (leftIn(s, u, "sessions") ?? "/sessions") : (u.last[at.group!] ?? groupPath(at.group!)))!
  return <Desk s={s} u={u} dev={dev} over={at} at={behind} />
}

function titleOf(s: State, path: string) {
  const at = placeOf(path), key = at?.topic ?? at?.key, found = key && subjectOf(s, key)
  const name = found && isHere(found) ? found.name : at?.group !== undefined ? dataOf(s.groups)?.find((g) => g.id === at.group)?.name : undefined
  return name ? `${name} · Imbo` : "Imbo"
}

export function App() {
  const s = useStore(), u = useUi(), now = usePath() + location.search, dev = useDev(), { lang } = useLanguage()
  const known = s.account !== undefined, to = known ? settled(s, u, dev, location.pathname, location.search) : now
  const { pathname: path, search } = new URL(to, location.origin)
  const theme = themeOf(u), title = titleOf(s, path)

  useEffect(() => {
    if (to !== now) navigate(to, { replace: true })
  }, [to, now])
  // Where each part was left, to come back to.
  useEffect(() => {
    const at = placeOf(path)
    if (!at || at.set || !s.account) return
    const last: Ui["last"] = { ...getUi().last, main: path }
    if (at.tab === "groups" && at.group !== undefined && !at.page) Object.assign(last, { [at.group]: path, group: String(at.group) })
    if ((at.tab === "sessions" || at.tab === "chats") && at.key) last[at.tab] = path
    setUi({ last })
  }, [path, s.account])
  // A chat no list has, such as a topic that was wrapped up, is asked for by itself.
  useEffect(() => {
    const at = placeOf(path)
    if (s.account) for (const key of [at?.key, at?.topic]) if (key?.startsWith("c:")) void chatHere(Number(key.slice(2)))
  }, [path, s.account?.id])
  useEffect(() => void (document.title = title), [title])
  // A file dropped where nothing takes it would open in place of the page.
  useEffect(() => {
    const stop = (e: DragEvent) => {
      if (e.defaultPrevented || !e.dataTransfer?.types.includes("Files")) return
      e.preventDefault()
      e.dataTransfer.dropEffect = "none"
    }
    addEventListener("dragover", stop)
    addEventListener("drop", stop)
    return () => {
      removeEventListener("dragover", stop)
      removeEventListener("drop", stop)
    }
  }, [])
  // The other layout has its own menus.
  useEffect(() => {
    const { menu, sheet } = getUi()
    if (menu) closeMenu()
    if (dev === "d" && sheet && ON_PHONES.includes(sheet.name)) closeSheet()
  }, [dev])
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.querySelector("meta[name=theme-color]")?.setAttribute("content", getComputedStyle(document.body).backgroundColor)
  }, [theme])
  // The first message made a conversation of what is open: on to its own address.
  useEffect(
    () =>
      onStarted((key, id) => {
        const at = placeOf(location.pathname), c = conversationOf(getState(), id)
        if (c && (at?.key === key || at?.topic === key)) navigate(talkPath(c), { replace: true })
      }),
    [],
  )
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229 || e.defaultPrevented) return
      const now = getUi()
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "k" && getState().account && placeOf(location.pathname) && !now.sheet && !now.view) {
        e.preventDefault()
        setUi({ palette: now.palette === null ? "" : null, menu: null })
      } else if (e.key === "Escape" && escape(now, placeOf(location.pathname))) e.preventDefault()
    }
    addEventListener("keydown", onKey)
    return () => removeEventListener("keydown", onKey)
  }, [])

  const first = path.split("/")[1], page = !known ? "wait" : !s.account || s.isNew || first === "i" ? "sign" : first === "admin" ? "admin" : "home"
  return (
    <Ground key={lang} dev={dev} theme={theme} size={u.size} still={page}>
      {!known ? (
        s.bootError && (
          <div className="mem-none is-failed is-mid is-page">
            <Failed why={s.bootError.message} again={() => void boot()} />
          </div>
        )
      ) : page === "sign" ? (
        <Sign s={s} u={u} dev={dev} next={nextPage(search)} code={first === "i" ? decodeURIComponent(path.split("/")[2] ?? "") : undefined} />
      ) : page === "admin" ? (
        <AdminPage s={s} u={u} dev={dev} at={path.split("/")[2]} />
      ) : (
        <Home s={s} u={u} dev={dev} path={path} />
      )}
      <Toast />
    </Ground>
  )
}
