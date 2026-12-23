import { useEffect, useRef, useState, type ReactNode } from "react"
import { Ellipsis, Hash, Info, KeyRound, Search, Shield, User, UserMinus, UserPlus, Users } from "lucide-react"
import type { Group } from "@/data/contract"
import {
  dataOf,
  dissolveGroup,
  getState,
  iRun,
  isBlocked,
  isMe,
  leaveGroup,
  makeOwner,
  removeGroupAvatar,
  removeMember,
  renameGroup,
  retry,
  setDiscoverable,
  setGroupAdmin,
  setGroupAvatar,
  setGroupSessions,
  type State,
} from "@/data/store"
import { t } from "@/i18n"
import { groupPath, groupSetPath, navigate, personPath } from "@/lib/router"
import { NameField, onEnter, Picture, Requests } from "@/people/parts"
import { B, Bold, Bones, CopyKey, Failed, Fold, Ghost, Key, Oops, Slot, Switch, useTry } from "@/ui/bits"
import { Person, Place, Tile } from "@/ui/faces"
import { choices, Finder, flip, split, type Choice } from "@/ui/finder"
import { Item, Line, Menu, Split, Sure } from "@/ui/frame"
import { I } from "@/ui/icons"
import type { View } from "@/ui/props"
import { attempt, shutSet, toast, toggleMenu } from "@/ui/state"
import { Hashes } from "./hashes"
import { GroupMenu } from "./menu"
import { badGroupName } from "./names"

// A group's settings (prototype/parts/9-groups.js): what it is, who is in it, its channels, and the way out. Only what I
// may change can be changed.

type Part = "profile" | "members" | "channels"
type Props = View & { g: Group }
const isPart = (k?: string): k is Part => k === "profile" || k === "members" || k === "channels"
const nameOfPart = { profile: () => t("About this group"), members: () => t("Members"), channels: () => t("Channels") }
const ownsIt = (s: State, g: Group) => !!g.owner && isMe(s, g.owner.id)
const askingIn = (s: State, g: Group) => (iRun(s, g) ? s.requests.filter((r) => r.kind === "join" && r.group?.id === g.id) : [])

// ── What it is ───────────────────────────────────────────────────────────────

function Findable({ g }: { g: Group }) {
  const { error, busy, run } = useTry()
  return (
    <>
      <div className="field is-tall">
        <span>{t("Let people find this group")}</span>
        <small>{g.discoverable ? t("Anyone can find it by name or ID. You or an admin lets them in.") : t("Only people you invite can join.")}</small>
        <span>
          <Switch on={g.discoverable} label={t("Let people find this group")} disabled={busy} onClick={() => void run(() => setDiscoverable(g.id, !g.discoverable))} />
        </span>
      </div>
      <Oops>{error}</Oops>
    </>
  )
}

/** Which of my sessions are in it. */
function Mine({ s, g, first }: { s: State; g: Group; first: boolean }) {
  const [open, setOpen] = useState(first), [pick, setPick] = useState<string[]>()
  const { error, busy, run } = useTry()
  const now = g.my_sessions.map((x) => `s:${x.id}`), picked = pick ?? now
  const [title, live] = choices(s, { only: ["mine"] })[0] ?? ["", []]
  const away = g.my_sessions.filter((x) => !live.some((y) => y.id === `s:${x.id}`)).map((x): Choice => ({ id: `s:${x.id}`, name: x.title, sub: t("Offline"), face: (n) => <Tile of={x} tool={x.tool} size={n} off /> }))
  const names = g.my_sessions.map((x) => x.title).join(t(", ")) || t("None so far")
  const shut = () => (setPick(undefined), setOpen(false))
  return (
    <>
      <div className="field">
        <span>{t("Your sessions")}</span>
        <b title={names}>{names}</b>
        <i className="grow" />
        <Key look="plain" sm aria-expanded={open} onClick={() => (open ? shut() : setOpen(true))}>
          {open ? t("Cancel") : t("Change")}
        </Key>
      </div>
      <Fold open={open}>
        <div className="g-mine">
          {s.agents.status === "loading" ? <Bones n={3} kind="list" /> : s.agents.status === "error" ? <Failed why={s.agents.error.message} again={() => retry("agents")} /> : <Finder groups={[[title, [...away, ...live]]]} picked={picked} onPick={(id) => setPick(flip(picked, id))} place={t("Search your sessions")} none={t("No session is open.")} />}
          <Oops>{error}</Oops>
          <div>
            <small>{t("They get the group's messages and can reply.")}</small>
            <Key sm busy={busy} disabled={!pick || (pick.length === now.length && pick.every((x) => now.includes(x)))} onClick={() => void run(() => setGroupSessions(g.id, split(picked).sessions)).then((ok) => ok && shut())}>
              {t("Save")}
            </Key>
          </div>
        </div>
      </Fold>
    </>
  )
}

/** The way out: I leave, or as the owner end it for everyone. `asked`: it is asked once more. */
function End({ s, dev, g, asked }: Props & { asked: boolean }) {
  const mine = ownsIt(s, g), [typed, setTyped] = useState(""), box = useRef<HTMLDivElement>(null)
  const { error, busy, run } = useTry()
  const ask = (on: boolean) => navigate(groupSetPath(g.id, on ? "leave" : "profile"), { replace: true })
  const ok = !mine || typed.trim() === g.name.trim(), channels = dataOf(s.channels[g.id] ?? { status: "loading" })?.channels.length ?? 0
  useEffect(() => {
    if (asked) box.current!.scrollIntoView({ block: "nearest" })
  }, [asked])
  const go = () => {
    if (!ok) return
    void run(async () => {
      if (!(await (mine ? dissolveGroup(g.id) : leaveGroup(g.id)))) return
      toast(mine ? t("{group} dissolved", { group: g.name }) : t("You left {group}", { group: g.name }), "success")
      const next = dataOf(getState().groups)?.[0]
      navigate(next ? groupPath(next.id) : dev === "p" ? "/groups" : "/sessions", { replace: true })
    })
  }
  return (
    <div className="set-end" ref={box}>
      {asked ? (
        <Sure yes={mine ? t("Dissolve") : t("Leave")} busy={busy} off={!ok} onYes={go} onNo={() => ask(false)}>
          <p>{mine ? <Bold words={t("for good")} say={(gone) => t("The group is gone for everyone in it ({n}), and all messages in its channels ({m}) are deleted {gone}. Type the group's name to confirm.", { n: g.members.length, m: channels, gone })} /> : t("You stop seeing its messages, and your sessions leave too. To come back, someone has to invite you.")}</p>
          {mine && (
            <label className="well focus-ring is-field">
              <input placeholder={g.name} aria-label={t("Type the group's name to confirm")} value={typed} autoComplete="off" spellCheck={false} onChange={(e) => setTyped(e.target.value)} onKeyDown={onEnter(go)} />
            </label>
          )}
          <Oops>{error}</Oops>
        </Sure>
      ) : (
        <>
          <Key look="danger" sm onClick={() => ask(true)}>
            {mine ? t("Dissolve group…") : t("Leave group…")}
          </Key>
          {mine && <small>{t("To leave, first make someone else the owner in Members")}</small>}
        </>
      )}
    </div>
  )
}

function Profile({ s, u, dev, g, at }: Props & { at?: string }) {
  const can = iRun(s, g), face = <Place name={g.name} src={g.avatar_url} size={76} />
  return (
    <div className="set-c">
      {can ? (
        <Picture face={face} change={t("Change the picture")} has={!!g.avatar_url} tired={t("The group's picture was changed too many times today. Try again tomorrow.")} onPick={(picture) => setGroupAvatar(g.id, picture)} onDrop={() => removeGroupAvatar(g.id)} />
      ) : (
        <div className="g-top">{face}</div>
      )}
      {can ? (
        <NameField label={t("Group name")} value={g.name} wrong={badGroupName} save={(name) => renameGroup(g.id, name)} />
      ) : (
        <div className="field">
          <span>{t("Group name")}</span>
          <b title={g.name}>{g.name}</b>
        </div>
      )}
      <div className="field">
        <span>{t("Group ID")}</span>
        <b className="num">{g.id}</b>
        <CopyKey label={t("Copy group ID")} text={String(g.id)} />
      </div>
      <Mine key={at === "sessions" ? "asked" : "x"} s={s} g={g} first={at === "sessions"} />
      {can && <Findable g={g} />}
      <End s={s} u={u} dev={dev} g={g} asked={at === "leave"} />
    </div>
  )
}

// ── Who is in it ─────────────────────────────────────────────────────────────

/** More people than this and there is a box to look one up in; so many of someone's sessions are named. */
const MANY = 10, NAMED = 6
type Folk = Group["members"][number]

function Row({ s, u, g, m, dev, up, asks, onAsk }: Props & { m: Folk; up: boolean; asks?: "out" | "give"; onAsk: (what?: "out" | "give") => void }) {
  const me = isMe(s, m.id), owner = g.owner?.id === m.id, name = me ? t("You") : m.name, menu = `folk:${m.id}`
  const { error, busy, run, clear } = useTry()
  const online = dataOf(s.channels[g.id] ?? { status: "loading" })?.sessions.some((x) => x.account_id === m.id && x.online)
  const list = m.sessions.map((x) => x.title), more = list.length - NAMED, all = list.join(t(", "))
  const tags = [owner ? t("Owner") : m.role === "admin" && t("Admin"), !m.active && t("Inactive"), isBlocked(s, m.id) && t("Blocked")]
  const face = <Person s={s} id={m.id} name={m.name} size={36} online={me || !!online} />
  const title = (
    <>
      <span title={name}>{name}</span>
      {tags.map((x) => x && <em key={x} className="role">{x}</em>)}
    </>
  )
  const sub = <span title={all}>{!list.length ? t("No sessions here") : more > 0 ? t("Sessions: {list} and more, {n} in all", { list: list.slice(0, NAMED).join(t(", ")), n: list.length }) : t("Sessions: {list}", { list: all })}</span>
  const icon = (of: typeof User) => <I of={of} size={17} />
  const see = () => navigate(personPath(m.id))
  const sure = async (f: () => Promise<unknown>, says: string) => {
    if (!(await run(f))) return
    onAsk()
    toast(says, "success")
  }
  const admin = m.role === "admin", n = list.length
  return (
    <div className="folk" data-flip={`folk:${m.id}`}>
      {me || !iRun(s, g) || owner ? (
        <Line face={face} name={title} sub={sub} onClick={me ? undefined : see} go={!me} />
      ) : (
        <Line face={face} name={title} sub={sub}>
          <span className="has-menu">
            <Ghost label={t("Manage {name}", { name: m.name })} aria-expanded={u.menu?.name === menu} onClick={() => toggleMenu(menu)}>
              <I of={Ellipsis} size={dev === "p" ? 20 : 18} />
            </Ghost>
            <Menu name={menu} label={t("Manage {name}", { name: m.name })} style={{ right: 0, minWidth: 200, ...(up ? { bottom: 36, top: "auto" } : { top: 36 }) }}>
              <Item icon={icon(User)} name={t("View profile")} onClick={see} />
              <Item
                icon={icon(Shield)}
                name={admin ? t("Remove as admin") : t("Make admin")}
                onClick={() => void attempt(async () => (await setGroupAdmin(g.id, m.id, !admin)) && toast(admin ? t("{name} is no longer an admin of {group}.", { name: m.name, group: g.name }) : t("{name} is now an admin of {group}.", { name: m.name, group: g.name }), "success"))}
              />
              {ownsIt(s, g) && m.active && <Item icon={icon(KeyRound)} name={t("Make them the owner…")} onClick={() => (clear(), onAsk("give"))} />}
              <Item icon={icon(UserMinus)} name={t("Remove from group…")} red onClick={() => (clear(), onAsk("out"))} />
            </Menu>
          </span>
        </Line>
      )}
      <Slot on={!!asks}>
        {asks === "give" ? (
          <Sure yes={t("Make owner")} danger={false} busy={busy} onYes={() => void sure(() => makeOwner(g.id, m.id), t("{name} is now the owner of {group}", { name: m.name, group: g.name }))} onNo={() => onAsk()}>
            <p>{t("Make {name} the owner? From then on they can dissolve the group or change its owner. You become a member.", { name: m.name })}</p>
            <Oops>{error}</Oops>
          </Sure>
        ) : (
          <Sure yes={t("Remove from group")} busy={busy} onYes={() => void sure(() => removeMember(g.id, m.id), t("{name} removed from {group}", { name: m.name, group: g.name }))} onNo={() => onAsk()}>
            <p>{n === 0 ? t("Remove {name} from the group? After that only the owner and admins can invite them back.", { name: m.name }) : n === 1 ? t("Remove {name} from the group? Their session leaves too. After that only the owner and admins can invite them back.", { name: m.name }) : t("Remove {name} from the group? Their {n} sessions leave too. After that only the owner and admins can invite them back.", { name: m.name, n })}</p>
            <Oops>{error}</Oops>
          </Sure>
        )}
      </Slot>
    </div>
  )
}

function Members({ s, u, dev, g }: Props) {
  const [q, setQ] = useState(""), [asks, setAsks] = useState<{ id: number; what: "out" | "give" }>()
  const v = q.trim().toLowerCase(), rank = (m: Folk) => (m.id === g.owner?.id ? 0 : m.role === "admin" ? 1 : m.active ? 2 : 3)
  const all = g.members.filter((m) => !v || [m.name, String(m.id), ...m.sessions.map((x) => x.title)].some((x) => x.toLowerCase().includes(v))).sort((a, b) => rank(a) - rank(b))
  return (
    <div className="set-c">
      <Requests all={askingIn(s, g)} here />
      {g.members.length > MANY && (
        <label className="well focus-ring is-field mem-q">
          <I of={Search} size={16} />
          <input placeholder={t("Find a member or session")} aria-label={t("Find a member or session")} value={q} autoComplete="off" spellCheck={false} onChange={(e) => setQ(e.target.value)} />
        </label>
      )}
      {all.map((m, i) => (
        <Row key={m.id} s={s} u={u} g={g} m={m} dev={dev} up={i > 3 && i > all.length - 4} asks={asks?.id === m.id ? asks.what : undefined} onAsk={(what) => setAsks(what && { id: m.id, what })} />
      ))}
      {!all.length && <p className="mem-none">{t("Nothing named “{word}”.", { word: q.trim() })}</p>}
      <B cls="line is-add" data-flip="inv" onClick={() => navigate(`/groups/${g.id}/invite`)}>
        <span className="act-i">
          <I of={UserPlus} size={18} />
        </span>
        <b>{t("Invite people")}</b>
      </B>
    </div>
  )
}

// ── All of it ────────────────────────────────────────────────────────────────

/** On a phone: the parts, and what can be done at once. */
function Front({ s, u, dev, g }: Props) {
  const knocks = askingIn(s, g).length, channels = dataOf(s.channels[g.id] ?? { status: "loading" })?.channels.filter((c) => !c.archived).length
  const to = (part: Part) => () => navigate(groupSetPath(g.id, part))
  return (
    <div className="set-c">
      <Line icon={<I of={Info} />} name={nameOfPart.profile()} onClick={to("profile")} go />
      <Line icon={<I of={Users} />} name={nameOfPart.members()} onClick={to("members")} go>
        {knocks > 0 ? <em className="unread">{knocks}</em> : <small>{g.members.length}</small>}
      </Line>
      <Line icon={<I of={Hash} />} name={nameOfPart.channels()} onClick={to("channels")} go>
        <small>{channels}</small>
      </Line>
      <GroupMenu s={s} u={u} dev={dev} g={g} />
    </div>
  )
}

/** A group's settings: a window of their own on a wide one, the page of `part` on a phone. `leave` and `sessions` are the profile with that opened. */
export function GroupSet({ part, ...x }: Props & { part: string[] }): ReactNode {
  const { s, g, dev } = x, [k] = part, at = isPart(k) ? k : "profile"
  if (dev === "p" && !k) return <Front {...x} />
  const body = at === "members" ? <Members {...x} /> : at === "channels" ? <Hashes {...x} /> : <Profile {...x} at={k} />
  if (dev === "p") return body
  return (
    <Split
      label={t("Group settings")}
      head={
        <>
          <Place name={g.name} src={g.avatar_url} size={32} />
          <b title={g.name}>{g.name}</b>
        </>
      }
      name={nameOfPart[at]()}
      at={at}
      parts={[
        ["profile", nameOfPart.profile()],
        ["members", nameOfPart.members(), askingIn(s, g).length],
        ["channels", nameOfPart.channels()],
      ]}
      pick={(k) => navigate(groupSetPath(g.id, k), { replace: true })}
      onClose={shutSet}
    >
      {body}
    </Split>
  )
}
export const groupSetTitle = (_s: State, g: Group, [k]: string[]) => (k ? nameOfPart[isPart(k) ? k : "profile"]() : g.name)
