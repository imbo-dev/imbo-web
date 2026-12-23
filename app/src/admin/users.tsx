import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { Ban, Ellipsis, Search, Trash2, Undo2, X } from "lucide-react"
import type { AdminAccount } from "@/data/contract"
import { admin } from "@/data/store"
import { t } from "@/i18n"
import { clock, longDate, sameDay, shortDate } from "@/lib/format"
import { useQuery } from "@/lib/router"
import { onEnter } from "@/people/parts"
import { useAsked } from "@/programs/parts"
import { Bones, Ghost, Oops, Slot, Spin, useTry } from "@/ui/bits"
import { Avatar } from "@/ui/faces"
import { Item, Line, Menu } from "@/ui/frame"
import { I } from "@/ui/icons"
import { toast, toggleMenu, type Dev, type Ui } from "@/ui/state"
import { Asked, banning, banWords, Broken, Head, isLong, None, numberIn, Pager, scrolls, spanOf, turn, usePages } from "./parts"

// Accounts (API-065 to API-067, API-070), the newest first: found by their ID or a part of their email; banned, let back
// in, and once banned deleted.

const DAY = 86_400_000
/** The sentence that says when it was last there. */
function seenOf(at?: string) {
  if (!at) return t("Never active")
  const min = Math.floor((Date.now() - Date.parse(at)) / 60_000), now = new Date().toISOString()
  if (min < 60) return t("Active {n} min ago", { n: Math.max(1, min) })
  if (sameDay(at, now)) return t("Active at {time}", { time: clock(at) })
  if (sameDay(at, new Date(Date.now() - DAY).toISOString())) return t("Active yesterday")
  return t("Active {date}", { date: dayOf(at) })
}
/** Only another year needs saying. */
const dayOf = (at: string) => (at.slice(0, 4) === String(new Date().getFullYear()) ? shortDate(at) : longDate(at))

/** What is being looked for goes into the address once the typing stops. */
function Find({ q }: { q: string }) {
  const [text, setText] = useState(q), [was, setWas] = useState(q), box = useRef<HTMLInputElement>(null)
  if (was !== q) {
    setWas(q)
    if (text.trim() !== q) setText(q)
  }
  useEffect(() => {
    const to = text.trim()
    if (to === q) return
    const id = setTimeout(() => turn({ q: to || undefined, page: undefined }), 300)
    return () => clearTimeout(id)
  }, [text, q])
  return (
    <label className="well focus-ring is-field ad-find">
      <I of={Search} size={18} />
      <input ref={box} placeholder={t("Account ID or email")} aria-label={t("Find an account by its ID or email")} value={text} maxLength={200} autoComplete="off" autoCapitalize="off" spellCheck={false} enterKeyHint="search" onChange={(e) => setText(e.target.value)} />
      {text && (
        <Ghost xs label={t("Clear")} onClick={() => (setText(""), box.current!.focus())}>
          <I of={X} size={16} />
        </Ghost>
      )}
    </label>
  )
}

/** What is asked about one of them. `n`: a new one each time, so it starts over with nothing typed. */
type Ask = { id: number; what: "ban" | "delete"; n: number }

export function Users({ u, dev, changed }: { u: Ui; dev: Dev; changed: () => void }) {
  const query = useQuery(), q = query.get("q")?.trim() ?? "", page = numberIn(query, "page") ?? 1, key = `${page} ${q}`
  const { data, why, again, put } = useAsked(async () => ({ ...(await admin.accounts(q, page)), key, page, q }), [key])
  const box = useRef<HTMLDivElement>(null), here = data?.key === key ? data : undefined
  const [asks, setAsks] = useState<Ask>(), times = useRef(0)
  usePages(box, page, here)
  useEffect(() => setAsks(undefined), [key])

  const span = data && spanOf(data.page, data.total)
  const pager = !!data?.total && (
    <Pager page={page} total={data.total}>
      {!data.q ? t("{from}–{to} of {n}, newest first", span) : isLong(data.total) ? t("{from}–{to} of {n} found", span) : t("{n} found", { n: data.total })}
    </Pager>
  )
  // An answer can come when another page is asked for already: what it changed isn't on that one.
  const held = useRef(here)
  useLayoutEffect(() => {
    held.current = here
  })
  const now = (a: AdminAccount) => {
    const l = held.current
    if (l) put({ ...l, accounts: l.accounts.map((x) => (x.id === a.id ? a : x)) })
    changed()
  }
  const gone = (id: number) => {
    const l = held.current
    setAsks(undefined)
    if (!l) return
    put({ ...l, accounts: l.accounts.filter((x) => x.id !== id), total: l.total - 1 })
    again()
    box.current!.focus()
  }
  return (
    <>
      <Head dev={dev} name={t("Users")}>
        {dev === "d" && (
          <>
            {pager}
            <Find q={q} />
          </>
        )}
      </Head>
      {dev === "p" && (
        <>
          <Find q={q} />
          {pager}
        </>
      )}
      <div ref={box} tabIndex={-1} className={scrolls(dev)}>
        {why && !here ? (
          <Broken why={why} again={again} />
        ) : !data ? (
          <Bones kind="list" />
        ) : !data.total ? (
          data.q ? <None title={t("No account matches")} sub={t("Look by the whole account ID, or by a part of the email.")} /> : <None title={t("No accounts yet")} />
        ) : (
          <div className="ad-rows ad-users" aria-busy={!here} inert={!here}>
            {data.accounts.map((a) => (
              <User key={a.id} a={a} u={u} dev={dev} asks={asks?.id === a.id ? asks : undefined} onAsk={(what) => setAsks(what && { id: a.id, what, n: ++times.current })} onNow={now} onGone={() => gone(a.id)} />
            ))}
          </div>
        )}
      </div>
    </>
  )
}

type Props = { a: AdminAccount; u: Ui; dev: Dev; asks?: Ask; onAsk: (what?: Ask["what"]) => void; onNow: (a: AdminAccount) => void; onGone: () => void }
function User({ a, u, dev, asks, onAsk, onNow, onGone }: Props) {
  const { error, busy, run, clear } = useTry(), [up, setUp] = useState(false), box = useRef<HTMLDivElement>(null)
  const { name } = a, menu = `user:${a.id}`, seen = seenOf(a.last_active_at), label = t("Manage {name}", { name })
  const close = () => {
    clear()
    onAsk()
    box.current?.querySelector<HTMLElement>(".has-menu > button")?.focus()
  }
  const ban = async () => {
    if (!(await run(async () => onNow((await banning(() => admin.ban(a.id))).account)))) return
    close()
    toast(t("{name} is banned.", { name }), "success")
  }
  const unban = async () => (await run(async () => onNow(await admin.unban(a.id)))) && toast(t("{name} isn't banned any more.", { name }), "success")
  const remove = async () => {
    if (!(await run(() => admin.deleteAccount(a.id)))) return
    onGone()
    toast(t("{name}'s account is deleted.", { name }), "success")
  }
  const ask = (what: Ask["what"]) => (clear(), onAsk(what))
  return (
    <div ref={box} className="folk">
      <Line
        face={<Avatar name={name} src={a.avatar_url} size={40} />}
        name={
          <>
            <span title={name}>{name}</span>
            {a.admin && <em className="role">{t("Admin")}</em>}
            {a.banned_at && <em className="role is-red">{t("Banned {date}", { date: dayOf(a.banned_at) })}</em>}
          </>
        }
        sub={
          <>
            <span className="is-text num">{`${a.id} · ${a.email}`}</span>
            {dev === "p" && <span>{seen}</span>}
          </>
        }
      >
        {dev === "d" && <small>{seen}</small>}
        {a.admin ? (
          <i className="ad-gap" />
        ) : (
          <span className="has-menu">
            <Ghost
              label={label}
              aria-expanded={u.menu?.name === menu}
              aria-busy={busy || undefined}
              onClick={(e) => {
                if (busy) return
                // Low on the screen there is no room under it, and on a phone the tabs are there.
                setUp(e.currentTarget.getBoundingClientRect().bottom > innerHeight * 0.6)
                toggleMenu(menu)
              }}
            >
              {busy && !asks ? <Spin size={18} /> : <I of={Ellipsis} size={dev === "p" ? 20 : 18} />}
            </Ghost>
            <Menu name={menu} label={label} cls={`ad-menu ${up ? "is-up" : ""}`}>
              {a.banned_at ? (
                <>
                  <Item icon={<I of={Undo2} size={18} />} name={t("Unban")} onClick={() => void unban()} />
                  <Item icon={<I of={Trash2} size={18} />} name={t("Delete account…")} red onClick={() => ask("delete")} />
                </>
              ) : (
                <Item icon={<I of={Ban} size={18} />} name={t("Ban…")} red onClick={() => ask("ban")} />
              )}
            </Menu>
          </span>
        )}
      </Line>
      <Slot on={!!asks || !!error}>
        {asks?.what === "ban" ? (
          <Asked key={asks.n} yes={t("Ban")} busy={busy} error={error} onYes={() => void ban()} onNo={close}>
            {banWords(name)}
          </Asked>
        ) : asks ? (
          <Delete key={asks.n} a={a} busy={busy} error={error} onYes={() => void remove()} onNo={close} />
        ) : (
          <Oops>{error}</Oops>
        )}
      </Slot>
    </div>
  )
}

/** Either language's word counts, whatever the page is in. */
const WORD = /^(DELETE|删除账号)$/i
function Delete({ a, busy, error, onYes, onNo }: { a: AdminAccount; busy: boolean; error?: string; onYes: () => void; onNo: () => void }) {
  const [typed, setTyped] = useState(""), ok = WORD.test(typed.trim())
  return (
    <Asked
      yes={t("Delete account")}
      busy={busy}
      off={!ok}
      error={error}
      onYes={onYes}
      onNo={onNo}
      field={
        <label className="well focus-ring is-field">
          <input placeholder={t("Type DELETE to confirm")} aria-label={t("Type DELETE to confirm")} value={typed} readOnly={busy} autoComplete="off" autoCapitalize="off" spellCheck={false} onChange={(e) => setTyped(e.target.value)} onKeyDown={onEnter(() => ok && onYes())} />
        </label>
      }
    >
      {t("Delete {name}'s account for good? Contacts, messages and files go, and the groups it owns are dissolved. Reports stay. {email} can sign up again as a new account.", { name: a.name, email: a.email })}
    </Asked>
  )
}
