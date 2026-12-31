import { useState, type ReactNode } from "react"
import { AppWindow, ArrowUpRight, Bell, BellOff, ChevronRight, ConciergeBell, Info, Laptop, Share, Shield, SunMoon } from "lucide-react"
import { Assistants } from "@/assistants/pref"
import { connectPath, halfOf, metOf, noteOf } from "@/assistants/steps"
import type { Block } from "@/data/contract"
import { nameSchema, problem } from "@/data/schema"
import { contactOf, dataOf, muteGroup, photoOf, questionsTotal, removeAvatar, renameMe, retry, setAvatar, signOut, unblock, type State } from "@/data/store"
import { setLanguage, t, useLanguage } from "@/i18n"
import { longDate } from "@/lib/format"
import { navigate, personPath, setPath } from "@/lib/router"
import { NameField, Picture } from "@/people/parts"
import { Programs, ProgramsHead, programsTitle } from "@/programs/programs"
import { PALETTE_KEYS } from "@/shell/palette"
import { bye } from "@/sign/bye"
import { SITE, WRITE_TO } from "@/sign/parts"
import { B, Bones, CopyKey, Failed, Ghost, Key, onArrows, Switch, Tabs } from "@/ui/bits"
import { Avatar, Place } from "@/ui/faces"
import { Line, Split } from "@/ui/frame"
import { I } from "@/ui/icons"
import type { View } from "@/ui/props"
import { attempt, openSheet, setUi, shutSet, type Ui } from "@/ui/state"
import { Computers } from "./computers"

// My settings (prototype/parts/9-settings.js): my account, my computers, programs, and how this page looks and rings.

// ── My account ───────────────────────────────────────────────────────────────

function Account({ s, dev }: View) {
  const me = s.account!, blocks = dataOf(s.blocks), [busy, setBusy] = useState(false)
  const names = blocks && (blocks.map((b) => b.account.name).join(t(", ")) || t("None|yet"))
  const out = async () => {
    setBusy(true)
    bye.on = true
    if (await attempt(signOut)) navigate("/login", { replace: true })
    else bye.on = false
    setBusy(false)
  }
  return (
    <div className="set-c">
      <Picture face={<Avatar name={me.name} src={me.avatar_url} size={76} />} change={t("Change picture")} has={!!me.avatar_url} tired={t("Photo limit. Retry tomorrow.")} round onPick={setAvatar} onDrop={removeAvatar} />
      <NameField label={t("Name")} value={me.name} wrong={(name) => problem(nameSchema, name)} save={renameMe} />
      <div className="field">
        <span>{t("Account ID")}</span>
        <b className="num">{me.id}</b>
        <CopyKey label={t("Copy account ID")} text={String(me.id)} />
        {dev === "p" && "share" in navigator && (
          <Ghost label={t("Share account ID")} onClick={() => void navigator.share({ text: t("Imbo account ID: {id}", { id: me.id }) }).catch(() => undefined)}>
            <I of={Share} size={16} />
          </Ghost>
        )}
      </div>
      <div className="field">
        <span>{t("Email")}</span>
        <b className="is-mail" title={me.email}>{me.email}</b>
        <i className="grow" />
        <Key look="plain" sm onClick={() => openSheet({ name: "email" })}>
          {t("Change|email")}
        </Key>
      </div>
      <div className="field">
        <span>{t("Blocked users|people")}</span>
        <b title={names}>{names}</b>
        <i className="grow" />
        {s.blocks.status === "error" ? (
          <Key look="plain" sm onClick={() => retry("blocks")}>
            {t("Retry")}
          </Key>
        ) : (
          !!blocks?.length && (
            <Key look="plain" sm onClick={() => navigate(setPath("blocked"))}>
              {t("View")}
            </Key>
          )
        )}
      </div>
      {me.admin && <Line icon={<I of={Shield} size={18} />} name={t("Admin console")} onClick={() => navigate("/admin")} go />}
      <div className="set-end is-row">
        <Key look="plain" sm busy={busy} onClick={() => void out()}>
          {t("Sign out")}
        </Key>
        <small>{t("Sessions keep running")}</small>
        <i className="grow" />
        <Key look="danger" sm onClick={() => openSheet({ name: "delete-account" })}>
          {t("Delete account…")}
        </Key>
      </div>
    </div>
  )
}

function OneBlocked({ s, b }: { s: State; b: Block }) {
  const [busy, setBusy] = useState(false), { id, name } = b.account
  const back = async () => {
    setBusy(true)
    await attempt(() => unblock(id))
    setBusy(false)
  }
  return (
    <Line flip={`b:${id}`} face={<Avatar name={name} src={photoOf(s, id) ?? b.account.avatar_url} size={36} />} name={<span title={name}>{name}</span>} sub={t("Blocked on {date}", { date: longDate(b.created_at) })}>
      {contactOf(s, id) && (
        <Key look="plain" sm onClick={() => navigate(personPath(id))}>
          {t("View profile")}
        </Key>
      )}
      <Key look="plain" sm busy={busy} onClick={() => void back()}>
        {t("Unblock|row")}
      </Key>
    </Line>
  )
}
function Blocked({ s }: View) {
  const l = s.blocks
  return (
    <div className="set-c">
      {l.status === "loading" ? <Bones n={3} kind="list" /> : l.status === "error" ? <Failed why={l.error.message} again={() => retry("blocks")} /> : l.data.map((b) => <OneBlocked key={b.account.id} s={s} b={b} />)}
      <p className="mem-none">{dataOf(l)?.length === 0 ? t("No blocked users") : t("Silently blocks chats, requests and invites. Hides their group posts.")}</p>
    </div>
  )
}

// ── How it rings and looks ───────────────────────────────────────────────────

function Alerts({ s, dev }: View) {
  const l = s.groups
  return (
    <div className="set-c">
      <div className="halt notice is-info">
        <I of={BellOff} size={18} />
        <span>
          <b>{t("No web alerts")}</b>
          <small>{t("Set alerts in the mobile or desktop app")}</small>
        </span>
      </div>
      <h4>{t("Group alerts")}</h4>
      {l.status === "loading" ? (
        <Bones n={3} kind="list" />
      ) : l.status === "error" ? (
        <Failed why={l.error.message} again={() => retry("groups")} />
      ) : (
        l.data.map((g) => (
          <Line key={g.id} face={<Place name={g.name} src={g.avatar_url} size={36} />} name={<span title={g.name}>{g.name}</span>}>
            <Switch on={!g.muted} label={t("Notifications from {name}", { name: g.name })} onClick={() => void attempt(() => muteGroup(g.id, !g.muted))} />
          </Line>
        ))
      )}
      {!dataOf(l)?.length ? l.status === "ready" && <p className="mem-none">{t("No groups")}</p> : <p className="mem-none">{dev === "p" ? t("Hold for channel settings") : t("Right-click for channel settings")}</p>}
    </div>
  )
}

const LOOKS: Record<Ui["look"], () => string> = { auto: () => t("Follow system"), light: () => t("Light"), dark: () => t("Dark") }
function Look({ u }: View) {
  const { choice } = useLanguage()
  return (
    <div className="set-c">
      <h4>{t("Appearance")}</h4>
      <div className="skins" role="radiogroup" aria-label={t("Appearance")} onKeyDown={onArrows}>
        {(["auto", "light", "dark"] as const).map((v) => (
          <B key={v} cls="skin" role="radio" aria-checked={u.look === v} tabIndex={u.look === v ? 0 : -1} onClick={() => setUi({ look: v })}>
            <i className={`skin-p is-${v}`}>
              <b />
              <b />
              <b />
            </i>
            <span>{LOOKS[v]()}</span>
          </B>
        ))}
      </div>
      <h4>{t("Message text size")}</h4>
      <Tabs
        cls="is-flat"
        label={t("Message text size")}
        value={u.size}
        pick={(size) => setUi({ size })}
        options={[
          ["s", t("Small")],
          ["m", t("Standard")],
          ["l", t("Large")],
          ["xl", t("Extra large")],
        ]}
      />
      <h4>{t("Language")}</h4>
      <Tabs
        cls="is-flat"
        label={t("Language")}
        value={choice}
        pick={setLanguage}
        options={[
          ["system", t("Follow system")],
          ["zh", "简体中文"],
          ["en", "English"],
        ]}
      />
    </div>
  )
}

function Keys() {
  const all: [string, string[]][] = [
    [t("Sessions, people, channels"), PALETTE_KEYS === "⌘K" ? ["⌘", "K"] : ["Ctrl", "K"]],
    [t("Send"), ["Enter"]],
    [t("New line"), ["Shift", "Enter"]],
    [t("Mention session or person"), ["@"]],
    [t("Navigate lists and menus"), ["↑", "↓"]],
    [t("Close top layer"), ["Esc"]],
  ]
  return (
    <div className="set-c">
      {all.map(([name, keys]) => (
        <div key={name} className="line is-low">
          <span className="line-t">
            <b>{name}</b>
          </span>
          <span className="keys">
            {keys.map((x) => (
              <kbd key={x}>{x}</kbd>
            ))}
          </span>
        </div>
      ))}
    </div>
  )
}

function About() {
  const all = [
    [t("Help"), "https://github.com/imbo-dev/imbo#readme"],
    [t("Feedback"), `mailto:${WRITE_TO}`],
    [t("Terms of Service"), `${SITE}/terms`],
    [t("Privacy"), `${SITE}/privacy`],
  ]
  return (
    <div className="set-c">
      <div className="g-top">
        <img className="app-i" src="/favicon.svg" alt="" />
        <span className="line-t">
          <b>Imbo 2.0</b>
          <small>{t("Web updates automatically")}</small>
        </span>
      </div>
      {all.map(([name, to]) => (
        <a key={to} className="line state-layer focus-ring" href={to} target="_blank" rel="noreferrer">
          <span className="line-t">
            <b>{name}</b>
          </span>
          <I of={ArrowUpRight} size={16} />
        </a>
      ))}
    </div>
  )
}

// ── All of it ────────────────────────────────────────────────────────────────

const PARTS = {
  account: [() => t("Account"), Account],
  computers: [() => t("Computers"), Computers],
  programs: [() => t("Programs"), undefined],
  assistants: [() => t("Assistants"), Assistants],
  alerts: [() => t("Notifications"), Alerts],
  look: [() => t("Display and language"), Look],
  keys: [() => t("Shortcuts"), Keys],
  blocked: [() => t("Blocked users|people"), Blocked],
  about: [() => t("About"), About],
} satisfies Record<string, [() => string, ((x: View) => ReactNode) | undefined]>
type Part = keyof typeof PARTS
const partOf = (k?: string): Part => (k !== undefined && Object.hasOwn(PARTS, k) ? (k as Part) : "account")

/** A phone's tab of my own: who I am, and a row for each part. */
function Front({ s, u }: View) {
  const me = s.account!, waits = questionsTotal(s), n = dataOf(s.devices)?.length, known = s.agents.status === "ready", mates = metOf(s).length, half = halfOf(s)
  const rows: [Part, typeof Bell, ReactNode][] = [
    ["computers", Laptop, n !== undefined && <small>{n === 1 ? t("1|computers") : t("{n}|computers", { n })}</small>],
    ["programs", AppWindow, waits ? <small className="is-link">{waits === 1 ? t("1 pending") : t("{n} pending", { n: waits })}</small> : <small>{s.programs.length ? t("{n}|programs", { n: s.programs.length }) : t("Disconnected|programs")}</small>],
    ["assistants", ConciergeBell, known && <small key="mates">{mates ? t("{n}|assistants", { n: mates }) : half ? noteOf(s, half) : t("Not connected")}</small>],
    ["alerts", Bell, null],
    ["look", SunMoon, <small key="look">{LOOKS[u.look]()}</small>],
    ["about", Info, null],
  ]
  return (
    <>
      <B cls="me-card" onClick={() => navigate(setPath("account"))}>
        <Avatar name={me.name} src={me.avatar_url} size={64} />
        <span>
          <b title={me.name}>{me.name}</b>
          <small className="num">{me.id}</small>
        </span>
        <I of={ChevronRight} size={20} />
      </B>
      {rows.map(([k, icon, now]) => (
        <Line key={k} icon={<I of={icon} />} name={PARTS[k][0]()} onClick={() => navigate(k === "assistants" && known && !mates ? connectPath() : setPath(k))} go>
          {now}
        </Line>
      ))}
    </>
  )
}

/** My settings: a window of their own on a wide one, the page of `part` on a phone. */
export function Settings({ part, ...x }: View & { part: string[] }): ReactNode {
  const { s, dev } = x, me = s.account!
  if (dev === "p" && !part.length) return <Front {...x} />
  const at = partOf(part[0]), Body = PARTS[at][1], body = Body ? <Body {...x} /> : <Programs {...x} part={part.slice(1)} />
  if (dev === "p") return body
  const parts = (Object.keys(PARTS) as Part[]).filter((k) => k !== "blocked" || at === k || !!dataOf(s.blocks)?.length)
  return (
    <Split
      label={t("Settings")}
      offline={s.offline}
      head={
        <>
          <Avatar name={me.name} src={me.avatar_url} size={32} />
          <b title={me.name}>{me.name}</b>
        </>
      }
      name={at === "programs" ? <ProgramsHead s={s} part={part.slice(1)} /> : PARTS[at][0]()}
      at={at}
      parts={parts.map((k): [Part, string, number?] => [k, PARTS[k][0](), k === "programs" ? questionsTotal(s) : 0])}
      pick={(k) => navigate(setPath(k), { replace: true })}
      onClose={shutSet}
    >
      {body}
    </Split>
  )
}
export const settingsTitle = (s: State, part: string[]) => (!part.length ? t("Me") : part[0] === "programs" ? programsTitle(s, part.slice(1)) : PARTS[partOf(part[0])][0]())
