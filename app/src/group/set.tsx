import { useEffect, useRef, useState, type ReactNode } from "react"
import { Ellipsis, KeyRound, Search, Shield, User, UserMinus, UserPlus } from "lucide-react"
import { seek } from "@/chat/pick"
import type { Conversation, Group } from "@/data/contract"
import {
  channelsOf,
  conversationTitle,
  dataOf,
  dissolveGroup,
  getState,
  iRun,
  isBlocked,
  isMe,
  joinsOf,
  leaveGroup,
  makeOwner,
  muteGroup,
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
import { toolName } from "@/lib/format"
import { goUp, groupPath, groupSetPath, navigate, parentOf, personPath } from "@/lib/router"
import { glide } from "@/ui/glide"
import { NameField, onEnter, Picture, Requests } from "@/people/parts"
import { B, Bold, Bones, CopyKey, cut, Failed, Fold, Ghost, Key, Oops, Retype, Slot, Swap, Switch, Tabs, useTry } from "@/ui/bits"
import { Person, Place, Tile } from "@/ui/faces"
import { choices, Finder, flip, split, type Choice, type Part as Choices } from "@/ui/finder"
import { Item, Line, Menu, Split, Sure } from "@/ui/frame"
import { I } from "@/ui/icons"
import type { View } from "@/ui/props"
import { attempt, shutSet, toast, toggleMenu } from "@/ui/state"
import { Hashes } from "./hashes"
import { badGroupName } from "./names"

// A group's settings (prototype/parts/9-groups.js): what it is, who is in it, its channels, and the way out. Only what I
// may change can be changed.

type Part = "profile" | "members" | "channels"
type Props = View & { g: Group }
const isPart = (k?: string): k is Part => k === "profile" || k === "members" || k === "channels"
const nameOfPart = { profile: () => t("About|group"), members: () => t("Members"), channels: () => t("Channels") }
const ownsIt = (s: State, g: Group) => !!g.owner && isMe(s, g.owner.id)

// ── What it is ───────────────────────────────────────────────────────────────

function Findable({ g }: { g: Group }) {
  const { error, busy, run } = useTry()
  return (
    <>
      <div className="field is-tall">
        <span>{t("Searchable")}</span>
        <small>{g.discoverable ? t("Anyone can find it by name or ID. You or an admin lets them in.") : t("Only people you invite can join.")}</small>
        <span>
          <Switch on={g.discoverable} label={t("Searchable")} disabled={busy} onClick={() => void run(() => setDiscoverable(g.id, !g.discoverable))} />
        </span>
      </div>
      <Oops>{error}</Oops>
    </>
  )
}

const LOADING = { status: "loading" } as const
const firstOf = (s: State, g: Group) => dataOf(s.channels[g.id] ?? LOADING)?.channels.find((c) => c.main)
export const mineTitle = (s: State, g: Group) => {
  const main = firstOf(s, g)
  return t("Your sessions in {channel}", { channel: main ? conversationTitle(main) : t("General") })
}

/** Which of my sessions listen in its first channel; in the others they are turned on beside the chat (channel/hears.tsx). Nothing is changed before it is saved. */
function useMine(s: State, g: Group) {
  const [pick, setPick] = useState<string[]>(), { error, busy, run, clear } = useTry()
  const now = g.my_sessions.map((x) => `s:${x.id}`), picked = pick ?? now
  const [part] = choices(s, { only: "mine" }), live = part.groups.flatMap(([, l]) => l)
  const away = g.my_sessions.filter((x) => !live.some((y) => y.id === `s:${x.id}`)).map((x): Choice => ({ id: `s:${x.id}`, name: x.title, sub: t("Offline"), face: (n) => <Tile of={x} tool={x.tool} size={n} off /> }))
  return {
    parts: (rows: Choice[]): Choices[] => [{ ...part, groups: [["", rows]] }],
    all: [...away, ...live],
    now,
    picked,
    error,
    busy,
    same: pick === undefined || (pick.length === now.length && pick.every((x) => now.includes(x))),
    flip: (id: string) => (clear(), setPick(flip(picked, id))),
    drop: () => (clear(), setPick(undefined)),
    save: () => run(() => setGroupSessions(g.id, split(picked).sessions)),
  }
}

/** On a wide window it unfolds under its row. */
function Mine({ s, g, first }: { s: State; g: Group; first: boolean }) {
  const [open, setOpen] = useState(first), m = useMine(s, g), heard = mineTitle(s, g)
  const names = g.my_sessions.map((x) => x.title).join(t(", ")) || t("None|yet")
  const shut = () => (m.drop(), setOpen(false))
  return (
    <>
      <div className="field">
        <span className="is-long" title={heard}>{heard}</span>
        <b title={names}>{names}</b>
        <i className="grow" />
        <Key look="plain" sm aria-expanded={open} onClick={() => (open ? shut() : setOpen(true))}>
          {open ? t("Cancel") : t("Change")}
        </Key>
      </div>
      <Fold open={open}>
        <div className="g-mine">
          {s.agents.status === "loading" ? <Bones n={3} kind="list" /> : s.agents.status === "error" ? <Failed why={s.agents.error.message} again={() => retry("agents")} /> : <Finder parts={m.parts(m.all)} picked={m.picked} onPick={m.flip} place={t("Search your sessions")} none={t("No sessions are open.")} />}
          <Oops>{m.error}</Oops>
          <div>
            <small>{t("They get what is said there and can reply.")}</small>
            <Key sm busy={m.busy} disabled={m.same} onClick={() => void m.save().then((ok) => ok && shut())}>
              {t("Save")}
            </Key>
          </div>
        </div>
      </Fold>
    </>
  )
}

/** On a phone it is a page over the group's. Those that listen stand first. */
export function MinePage({ s, g }: { s: State; g: Group }): ReactNode {
  const m = useMine(s, g), of = new Map(dataOf(s.agents)?.map((a) => [`s:${a.id}`, a]))
  const rows = m.all
    .map((x) => {
      const a = of.get(x.id)
      return a?.online ? { ...x, sub: `${a.device_name ?? t("Other computer")} · ${toolName(a.tool)}` } : x
    })
    .sort((a, b) => Number(m.now.includes(b.id)) - Number(m.now.includes(a.id)))
  if (s.agents.status === "loading") return <Bones n={7} kind="list" />
  if (s.agents.status === "error") return <Failed why={s.agents.error.message} again={() => retry("agents")} />
  return (
    <div className="make">
      <Finder parts={m.parts(rows)} picked={m.picked} chips={false} onPick={m.flip} place={t("Search your sessions")} none={t("No sessions are open.")} />
      <Oops>{m.error}</Oops>
      <footer>
        <Key look="send" busy={m.busy} disabled={m.same} onClick={() => void m.save().then((ok) => ok && goUp(parentOf(location.pathname)))}>
          {t("Save")}
        </Key>
      </footer>
    </div>
  )
}

/** What a wide window has in the group's menu and beside the chat. */
function More({ s, g }: { s: State; g: Group }) {
  const n = g.my_sessions.length, main = firstOf(s, g)
  const find = () => {
    navigate(groupPath(g.id, main!.id))
    seek(`c:${main!.id}`)
  }
  return (
    <div className="set-more">
      <Line low name={mineTitle(s, g)} onClick={() => navigate(groupSetPath(g.id, "sessions"))} go>
        <small>{n === 0 ? t("None|yet") : n === 1 ? t("1 session") : t("{n} sessions", { n })}</small>
      </Line>
      <Line low name={t("Mute the whole group")}>
        <Switch on={g.muted} label={t("Mute the whole group")} onClick={() => void attempt(() => muteGroup(g.id, !g.muted))} />
      </Line>
      {main && <Line low name={t("Search this group")} onClick={find} go />}
    </div>
  )
}

/** The way out: I leave, or as the owner end it for everyone. `asked`: it is asked once more. */
function End({ s, dev, g, asked }: Props & { asked: boolean }) {
  const mine = ownsIt(s, g), [typed, setTyped] = useState(""), box = useRef<HTMLDivElement>(null)
  const { error, busy, run } = useTry()
  const ask = (on: boolean) => navigate(groupSetPath(g.id, ...(on ? ["leave"] : [])), { replace: true })
  const ok = !mine || typed.trim().toLowerCase() === g.name.trim().toLowerCase(), channels = dataOf(s.channels[g.id] ?? LOADING)?.channels.length ?? 0
  useEffect(() => {
    const page = box.current!.closest<HTMLElement>(".pscroll, .scroll")
    if (asked && page) glide(page, "end", 300)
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
          <p>{mine ? <Bold words={t("for good")} say={(gone) => ends(g.members.length, channels, gone)} /> : t("You stop seeing its messages, and your sessions leave too. To come back, someone has to invite you.")}</p>
          {mine && (
            <Retype label={t("Type the group's name to confirm")} value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={onEnter(go)}>
              <b>{g.name}</b>
            </Retype>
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

/** What dissolving takes: of `n` people, and with more than one of `m` channels. */
const ends = (n: number, m: number, gone: string) =>
  n === 1
    ? t("This group and its messages are deleted {gone}. Type the group's name to confirm.", { gone })
    : m > 1
      ? t("All {n} people lose this group, and the messages in its {m} channels are deleted {gone}. Type the group's name to confirm.", { n, m, gone })
      : t("All {n} people lose this group, and its messages are deleted {gone}. Type the group's name to confirm.", { n, gone })

function Profile({ s, u, dev, g, at }: Props & { at?: string }) {
  const can = iRun(s, g), face = <Place name={g.name} src={g.avatar_url} size={76} />
  return (
    <div className="set-c">
      {can ? (
        <Picture face={face} change={t("Change picture|group")} has={!!g.avatar_url} tired={t("The group's picture was changed too many times today. Try again tomorrow.")} onPick={(picture) => setGroupAvatar(g.id, picture)} onDrop={() => removeGroupAvatar(g.id)} />
      ) : (
        <div className="g-top">{face}</div>
      )}
      {can ? (
        <NameField label={t("Name|group")} value={g.name} wrong={badGroupName} save={(name) => renameGroup(g.id, name)} />
      ) : (
        <div className="field">
          <span>{t("Name|group")}</span>
          <b title={g.name}>{g.name}</b>
        </div>
      )}
      <div className="field">
        <span>{t("Group ID")}</span>
        <b className="num">{g.id}</b>
        <CopyKey label={t("Copy group ID")} text={String(g.id)} />
      </div>
      {dev === "d" && <Mine key={at === "sessions" ? "asked" : "x"} s={s} g={g} first={at === "sessions"} />}
      {can && <Findable g={g} />}
      {dev === "p" && <More s={s} g={g} />}
      <End s={s} u={u} dev={dev} g={g} asked={at === "leave"} />
    </div>
  )
}

// ── Who is in it ─────────────────────────────────────────────────────────────

/** More people than this and there is a box to look one up in; so many of someone's sessions are named. */
const MANY = 10, NAMED = 6
/** As high as the menu of a member gets, with what is round it. */
const MENU = 210
type Folk = Group["members"][number]
type Asked = "out" | "give" | "admin"

function Row({ s, u, g, m, dev, asks, onAsk }: Props & { m: Folk; asks?: Asked; onAsk: (what?: Asked) => void }) {
  const me = isMe(s, m.id), owner = g.owner?.id === m.id, name = me ? t("You") : m.name, menu = `folk:${m.id}`
  const { error, busy, run, clear } = useTry(), [up, setUp] = useState(false)
  const online = dataOf(s.channels[g.id] ?? LOADING)?.sessions.some((x) => x.account_id === m.id && x.online)
  const list = m.sessions.map((x) => x.title), more = list.length - NAMED, all = list.join(t(", "))
  const tags = [owner ? t("Owner") : m.role === "admin" && t("Admin"), !m.active && t("Inactive"), isBlocked(s, m.id) && t("Blocked")]
  const face = <Person s={s} id={m.id} name={m.name} size={36} online={!me && !!online} />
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
  // Those an admin sees only for being one: no longer that, they'd be gone from their list.
  const without = (all: Conversation[] = []) => all.filter((c) => c.viewers && !c.viewers.includes(m.id)).length, unpicked = without(dataOf(s.channels[g.id] ?? LOADING)?.channels)
  const says = admin ? t("{name} is no longer an admin of {group}.", { name: m.name, group: g.name }) : t("{name} is now an admin of {group}.", { name: m.name, group: g.name })
  return (
    <div className="folk" data-flip={`folk:${m.id}`}>
      {me || !iRun(s, g) || owner ? (
        <Line face={face} name={title} sub={sub} onClick={me ? undefined : see} go={!me} />
      ) : (
        <Line face={face} name={title} sub={sub}>
          <span className="has-menu">
            <Ghost
              label={t("Manage {name}", { name: m.name })}
              aria-expanded={u.menu?.name === menu}
              onClick={(e) => {
                // Up where the list ends too soon under it: what goes past its end is cut off.
                const at = e.currentTarget.getBoundingClientRect(), box = e.currentTarget.closest(".scroll, .pscroll")!.getBoundingClientRect()
                setUp(at.bottom + MENU > box.bottom && at.top - MENU > box.top)
                toggleMenu(menu)
              }}
            >
              <I of={Ellipsis} size={dev === "p" ? 20 : 18} />
            </Ghost>
            <Menu name={menu} label={t("Manage {name}", { name: m.name })} style={{ right: 0, minWidth: 200, ...(up ? { bottom: 36, top: "auto" } : { top: 36 }) }}>
              <Item icon={icon(User)} name={t("View profile")} onClick={see} />
              <Item
                icon={icon(Shield)}
                name={admin ? t("Remove admin") : t("Make admin")}
                onClick={() =>
                  void attempt(async () => {
                    if (admin && without(await channelsOf(g.id))) return clear(), onAsk("admin")
                    if (await setGroupAdmin(g.id, m.id, !admin)) toast(says, "success")
                  })
                }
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
        ) : asks === "admin" ? (
          <Sure yes={t("Remove|admin")} danger={false} busy={busy} onYes={() => void sure(() => setGroupAdmin(g.id, m.id, false), says)} onNo={() => onAsk()}>
            <p>
              {unpicked === 1
                ? t("Remove {name} as admin? 1 channel is only for people who were picked. They weren't, so they won't see it any more.", { name: m.name })
                : t("Remove {name} as admin? {n} channels are only for people who were picked. They weren't, so they won't see those any more.", { name: m.name, n: unpicked })}
            </p>
            <Oops>{error}</Oops>
          </Sure>
        ) : (
          <Sure yes={t("Remove|member")} busy={busy} onYes={() => void sure(() => removeMember(g.id, m.id), t("{name} removed from {group}", { name: m.name, group: g.name }))} onNo={() => onAsk()}>
            <p>{n === 0 ? t("Remove {name} from the group? After that only the owner and admins can invite them back.", { name: m.name }) : n === 1 ? t("Remove {name} from the group? Their session leaves too. After that only the owner and admins can invite them back.", { name: m.name }) : t("Remove {name} from the group? Their {n} sessions leave too. After that only the owner and admins can invite them back.", { name: m.name, n })}</p>
            <Oops>{error}</Oops>
          </Sure>
        )}
      </Slot>
    </div>
  )
}

function Members({ s, u, dev, g }: Props) {
  const [q, setQ] = useState(""), [asks, setAsks] = useState<{ id: number; what: Asked }>()
  const v = q.trim().toLowerCase(), rank = (m: Folk) => (m.id === g.owner?.id ? 0 : m.role === "admin" ? 1 : m.active ? 2 : 3)
  const all = g.members.filter((m) => !v || [m.name, String(m.id), ...m.sessions.map((x) => x.title)].some((x) => x.toLowerCase().includes(v))).sort((a, b) => rank(a) - rank(b))
  return (
    <div className="set-c">
      <Requests all={joinsOf(s, g)} />
      {g.members.length > MANY && (
        <label className="well focus-ring is-field mem-q">
          <I of={Search} size={16} />
          <input placeholder={t("Find a member or session")} aria-label={t("Find a member or session")} value={q} autoComplete="off" spellCheck={false} onChange={(e) => setQ(e.target.value)} />
        </label>
      )}
      {all.map((m) => (
        <Row key={m.id} s={s} u={u} g={g} m={m} dev={dev} asks={asks?.id === m.id ? asks.what : undefined} onAsk={(what) => setAsks(what && { id: m.id, what })} />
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

const PARTS: Part[] = ["profile", "members", "channels"]
/** A group's settings: a window of their own on a wide one; on a phone a page with the parts across its top. `leave` and `sessions` are the profile with that opened. */
export function GroupSet({ part: [k], ...x }: Props & { part: string[] }): ReactNode {
  const { s, g, dev } = x, at = isPart(k) ? k : "profile"
  const body = at === "members" ? <Members {...x} /> : at === "channels" ? <Hashes {...x} /> : <Profile {...x} at={k} />
  const parts = PARTS.map((p): [Part, string, number] => [p, nameOfPart[p](), p === "members" ? joinsOf(s, g).length : 0]), pick = (p: Part) => navigate(groupSetPath(g.id, ...(p === "profile" ? [] : [p])), { replace: true })
  if (dev === "p")
    return (
      <>
        <Tabs label={t("Group settings")} value={at} options={parts.map((p) => [...p, true])} pick={pick} />
        <div className="pscroll">
          <Swap k={at} how={cut}>
            {body}
          </Swap>
        </div>
      </>
    )
  return (
    <Split
      label={t("Group settings")}
      offline={s.offline}
      head={
        <>
          <Place name={g.name} src={g.avatar_url} size={32} />
          <b title={g.name}>{g.name}</b>
        </>
      }
      name={nameOfPart[at]()}
      at={at}
      parts={parts}
      pick={pick}
      onClose={shutSet}
    >
      {body}
    </Split>
  )
}
