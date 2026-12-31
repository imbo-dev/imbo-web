import { useEffect } from "react"
import { isHere, subjectOf } from "@/chat/subject"
import type { Conversation } from "@/data/contract"
import { boot, chatHere, conversationOf, conversationTitle, dataOf, getState, onLost, onStarted, useStore, type State, type ThreadKey } from "@/data/store"
import { t, useLanguage } from "@/i18n"
import { reopen } from "@/lib/later"
import { goUp, groupPath, keepOver, navigate, onBack, parentOf, placeOf, talkPath, usePath, type Place } from "@/lib/router"
import { leftIn } from "@/shell/left"
import { admin, allow, home, sign } from "@/shell/parts"
import { visible } from "@/lib/visible"
import { Failed, Stay } from "@/ui/bits"
import { Crop } from "@/ui/crop"
import { Toast } from "@/ui/frame"
import { Ground } from "@/ui/move"
import { band, closeCrop, closeMenu, closeSheet, getUi, ON_PHONES, setUi, shutSet, themeOf, toast, unpick, useDev, useUi, type Dev, type Ui } from "@/ui/state"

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

/** Where this address should be instead: a page that needs signing in, an old link, a chat that lives somewhere else. */
function aim(s: State, u: Ui, dev: Dev, path: string, search: string): string | undefined {
  const old = MOVED.find(([from]) => from.test(path))
  if (old) return path.replace(...old) + (old[1] === "/login" ? search : "")
  const here = path + search
  // An invite says who it is from before anyone signs in.
  if (!s.account) return path === "/login" || path.startsWith("/i/") ? undefined : path === "/" ? "/login" : `/login?next=${encodeURIComponent(here)}`
  if (s.isNew) return path === "/welcome" ? undefined : `/welcome?next=${encodeURIComponent(path === "/login" ? nextPage(search) : here)}`
  if (path === "/login" || path === "/welcome") return nextPage(search)
  if (/^\/(i|admin|allow)(\/|$)/.test(path)) return undefined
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

/**
 * Channels I can't see any more (RULE-SEEN-004): out of the one that is open, to the group's first on a wide window and to
 * the list of them on a phone, and nothing of theirs stays open or is gone back to.
 */
function leave({ ids, chats }: { ids: Set<number>; chats: Conversation[] }) {
  const lost = (key?: ThreadKey | null) => !!key?.startsWith("c:") && ids.has(Number(key.slice(2)))
  const at = placeOf(location.pathname), c = lost(at?.key) ? chats.find((x) => at?.key === `c:${x.id}`) : undefined
  const { last, menu, sheet, seek, pick, wrap, view, jump, over, list, named } = getUi()
  const about = sheet && (("id" in sheet && sheet.name !== "section" && ids.has(sheet.id!)) || ("key" in sheet && lost(sheet.key)) || ("message" in sheet && ids.has(sheet.message.conversation.id)))
  const main = c && dataOf(getState().channels[c.group!] ?? { status: "loading" })?.channels.find((x) => x.main)
  const to = c && groupPath(c.group!, band() === "phone" ? undefined : main?.id)
  setUi({
    last: Object.fromEntries(Object.entries(last).map(([k, path]) => [k, lost(placeOf(path)?.key) ? groupPath(placeOf(path)!.group!) : lost(placeOf(path)?.topic) ? parentOf(path) : path])),
    named: Object.fromEntries(Object.entries(named).filter(([key]) => !lost(key as ThreadKey))),
    ...((c || ids.has(Number(/^chan:(\d+)$/.exec(menu?.name ?? "")?.[1]))) && { menu: null }),
    ...(about && { sheet: null, dirty: false }),
    ...(lost(seek?.key) && { seek: null }),
    ...(lost(pick?.key) && { pick: null }),
    ...(wrap && ids.has(wrap.id) && { wrap: null }),
    ...(lost(view?.at?.key) && { view: null }),
    ...(lost(jump?.key) && { jump: null }),
    ...(lost(over) && { over: null }),
    // A narrow window that shows the list goes on showing it.
    ...(to && list === location.pathname && { list: to }),
  })
  if (!c) return
  if (band() === "phone") goUp(to!)
  else navigate(to!, { replace: true })
  toast(t("Access to “{name}” removed", { name: conversationTitle(c) }), "gone")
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
  else if (u.crop) closeCrop()
  else if (u.palette !== null) setUi({ palette: null })
  else if (u.view && !(u.view.under && u.sheet)) setUi({ view: null })
  else if (u.sheet) closeSheet()
  else if (at?.set && getState().account) shutSet()
  else if (u.pick) unpick()
  else if (u.seek) setUi({ seek: null })
  else if (at?.topic) navigate(parentOf(location.pathname))
  else if (at?.key && at.key === u.over && band() !== "full") setUi({ over: null })
  else return false
  return true
}

function titleOf(s: State, path: string) {
  const at = placeOf(path), key = at?.topic ?? at?.key, found = key && subjectOf(s, key)
  const name = found && isHere(found) ? found.name : at?.group !== undefined ? dataOf(s.groups)?.find((g) => g.id === at.group)?.name : undefined
  return name ? `${name} · Imbo` : "Imbo"
}

const Stuck = (x: { why: string; again: () => void | Promise<void>; act?: string }) => (
  <div className="mem-none is-failed is-mid is-page">
    <Failed {...x} />
  </div>
)
/** In place of all of it, when it can't be drawn. */
export function Broken() {
  const u = useUi()
  return (
    <Ground dev={useDev()} theme={themeOf(u)} size={u.size}>
      <Stuck why={t("Page failed to load")} again={() => location.reload()} act={t("Reload")} />
    </Ground>
  )
}

export function App() {
  const s = useStore(), u = useUi(), now = usePath() + location.search, dev = useDev(), { lang } = useLanguage()
  const known = s.account !== undefined, to = known ? settled(s, u, dev, location.pathname, location.search) : now
  const { pathname: path, search } = new URL(to, location.origin)
  const theme = themeOf(u), title = titleOf(s, path)

  useEffect(() => {
    if (to === now) return
    // A narrow window that was sent to a list stays with it.
    if (getUi().list === location.pathname) setUi({ list: path })
    navigate(to, { replace: true })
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
  // A chat no list has, such as a topic that was wrapped up, is asked for by itself; so is one that has just left them.
  const at = placeOf(path), unlisted = [at?.key, at?.topic].filter((key) => key?.startsWith("c:") && subjectOf(s, key) === "loading").join()
  useEffect(() => {
    if (s.account && unlisted) for (const key of unlisted.split(",")) void chatHere(Number(key.slice(2)))
  }, [unlisted, s.account?.id])
  useEffect(() => void (document.title = visible(title)), [title])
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
  // The browser's Back closes what lies over the page before it leaves it.
  useEffect(() => onBack(() => escape(getUi(), undefined)), [])
  const over = !!u.sheet || !!u.view || !!u.crop || u.palette !== null || (dev === "p" && (!!u.menu || !!u.seek || (!!u.pick && !u.pick.out)))
  useEffect(() => keepOver(over))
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
  useEffect(() => onLost(leave), [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229 || e.defaultPrevented) return
      const now = getUi()
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "k" && getState().account && placeOf(location.pathname) && !now.sheet && !now.view && !now.crop) {
        e.preventDefault()
        setUi({ palette: now.palette === null ? "" : null, menu: null })
      } else if (e.key === "Escape" && escape(now, placeOf(location.pathname))) e.preventDefault()
    }
    addEventListener("keydown", onKey)
    return () => removeEventListener("keydown", onKey)
  }, [])
  // What the Tab key comes to is seen whole. Firefox leaves what is half in sight where it is, and older messages may come in above it.
  useEffect(() => {
    const onTab = (e: KeyboardEvent) => e.key === "Tab" && requestAnimationFrame(() => document.activeElement!.scrollIntoView({ block: "nearest", inline: "nearest" }))
    addEventListener("keydown", onTab)
    return () => removeEventListener("keydown", onTab)
  }, [])

  // While who is signed in is being asked, the file that is most likely wanted is on its way too.
  const first = path.split("/")[1], out = known ? !s.account || s.isNew : !u.last.main || first === "login"
  const signs = out || first === "i" ? sign : undefined, alone = !signs && (first === "admin" ? admin : first === "allow" ? allow : undefined)
  const file = (signs ?? (alone || home)).use(), page = !known || !file ? "wait" : signs ? "sign" : alone ? first : "home"
  return (
    <Ground key={lang} dev={dev} theme={theme} size={u.size} still={page}>
      {file === null ? (
        <Stuck why={t("Page failed to load")} again={reopen} />
      ) : !known ? (
        s.bootError && <Stuck why={s.bootError.message} again={() => void boot()} />
      ) : !file ? null : "Sign" in file ? (
        <file.Sign s={s} u={u} dev={dev} next={nextPage(search)} code={first === "i" ? decodeURIComponent(path.split("/")[2] ?? "") : undefined} />
      ) : "AdminPage" in file ? (
        <file.AdminPage s={s} u={u} dev={dev} at={path.split("/")[2]} />
      ) : "Allow" in file ? (
        <file.Allow s={s} u={u} dev={dev} id={decodeURIComponent(path.split("/")[2] ?? "")} />
      ) : (
        <file.Home s={s} u={u} dev={dev} path={path} />
      )}
      {dev === "p" ? (
        <Stay on={!!u.crop} ms={240}>
          {u.crop && <Crop dev={dev} crop={u.crop} />}
        </Stay>
      ) : (
        u.crop && <Crop dev={dev} crop={u.crop} />
      )}
      <Toast />
    </Ground>
  )
}
