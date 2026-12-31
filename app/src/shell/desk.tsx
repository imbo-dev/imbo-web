import { useEffect, type ReactNode } from "react"
import { ChevronDown, ChevronLeft, Ellipsis, MessagesSquare, PanelRight, Plus, Search as Glass, Settings as Gear, UserPlus, Users, X } from "lucide-react"
import { HelperSide } from "@/assistants/info"
import { HelperRows } from "@/assistants/rows"
import { Channels } from "@/channel/channels"
import { Members } from "@/channel/members"
import { Locked } from "@/channel/locked"
import { ChannelMenu } from "@/channel/menu"
import { KeepKey, topicDock, TopicHead, WrapKey } from "@/channel/topic"
import { FileList, TopicList } from "@/channel/topics"
import { seek } from "@/chat/pick"
import { isHere, subjectOf, type Found, type Subject } from "@/chat/subject"
import { ComposerBones } from "@/chat/composer"
import { Talk } from "@/chat/talk"
import { Look } from "@/chat/look"
import { Viewer } from "@/chat/viewer"
import type { Group } from "@/data/contract"
import { callsOf, conversationOf, cutOff, dataOf, groupOf, iRun, isMe, nowOf, pendingTotal, photoOf, questionsTotal, refreshList, retry, retryChannels, shownGroup, stayOf, waitingTotal, type Load, type State } from "@/data/store"
import { GroupMenu } from "@/group/menu"
import { t } from "@/i18n"
import { goUp, groupPath, navigate, placeOf, parentOf, personPath, setPath, type Place } from "@/lib/router"
import { AddContact } from "@/people/add"
import { ContactRows } from "@/people/contacts"
import { PersonMenu } from "@/people/menu"
import { PersonPage } from "@/people/person"
import { Info } from "@/session/info"
import { SessionMenu } from "@/session/menu"
import { B, BarBones, Bones, Failed, Ghost, Key, Offline, Search, Swap, TabBones, Tabs, upTo99 } from "@/ui/bits"
import { Avatar, MateFace, TalkFace, Tile } from "@/ui/faces"
import { CloseOver, Item, Menu, Modal } from "@/ui/frame"
import { ChannelMark, ChatIcon, ChatSolid, I, SessionIcon, SessionSolid } from "@/ui/icons"
import { Part } from "@/ui/part"
import type { View } from "@/ui/props"
import { besideShown, closeSheet, getUi, openSheet, setUi, shutSet, showBeside, toggleMenu, useBand, type Sheet } from "@/ui/state"
import { GroupKeys } from "./groups"
import { ChatRows, chatActs, Directory } from "./lists"
import { Nothing } from "./nothing"
import { Palette, PALETTE_KEYS } from "./palette"
import { connect, rest, type Rest } from "./parts"

// The app on a wide window (prototype/screens/d-main.js), four columns: the rail with a place for my sessions, my chats
// and each group; the list of what is in that place; the chat; and beside it who listens, a topic, or the session.

/** A list that isn't there yet, or couldn't be fetched. */
export const Listed = ({ l, again, tall, children }: { l: Load<unknown>; again: () => void; tall?: boolean; children: ReactNode }) => (l.status === "loading" ? <Bones kind="list" tall={tall} /> : l.status === "error" ? <Failed why={l.error.message} again={again} /> : children)

// ── The rail ─────────────────────────────────────────────────────────────────

function Rail({ s, u, at }: { s: State; u: View["u"]; at: Place }) {
  const now = at.page === "new-group" ? "+" : at.tab === "people" ? "chats" : at.tab === "groups" ? String(at.group) : at.tab
  // A narrow window goes to the list of it.
  const to = (path: string) => (navigate(path), setUi({ list: path }))
  const fixed = (id: "sessions" | "chats", name: string, icon: ReactNode, n: number) => (
    <B cls="rail-i" aria-current={now === id ? "page" : undefined} onClick={() => to(now === id ? `/${id}` : (u.last[id] ?? `/${id}`))}>
      <span className="rail-ic">
        {icon}
        {n > 0 && <em className="unread">{upTo99(n)}</em>}
      </span>
      <small>{name}</small>
    </B>
  )
  return (
    <nav className="rail" aria-label={t("Destination")}>
      {fixed("sessions", t("Sessions"), now === "sessions" ? <I of={SessionSolid} size={22} /> : <I of={SessionIcon} size={22} />, waitingTotal(s) + questionsTotal(s))}
      {fixed("chats", t("Chats"), now === "chats" ? <I of={ChatSolid} size={22} /> : <I of={ChatIcon} size={22} />, pendingTotal(s) + callsOf(s).length)}
      <hr />
      <GroupKeys s={s} now={at.tab === "groups" && at.page !== "new-group" ? at.group : undefined} go={(path, id) => to(u.last[id] ?? path)}>
        <B cls="rail-add" title={t("Add group")} aria-label={t("Add group")} aria-current={now === "+" ? "page" : undefined} onClick={() => navigate("/groups/new")}>
          <I of={Plus} size={20} />
        </B>
      </GroupKeys>
    </nav>
  )
}

// ── The list ─────────────────────────────────────────────────────────────────

function Mine({ s }: { s: State }) {
  const me = s.account!, n = dataOf(s.agents)?.filter((a) => a.online).length
  return (
    <div className="mebar">
      <B onClick={() => navigate(setPath())}>
        <Avatar name={me.name} src={photoOf(s, me.id)} size={32} />
        <span>
          <b>{me.name}</b>
          {n !== undefined && <small>{n === 1 ? t("1 session online") : n ? t("{n} sessions online", { n }) : t("No sessions online")}</small>}
        </span>
      </B>
      <Ghost label={t("Settings")} onClick={() => navigate(setPath())}>
        <I of={Gear} size={18} />
      </Ghost>
    </div>
  )
}

/** Under a group's name: who is in it, and how many of the sessions there are online. */
export function groupLine(s: State, g: Group) {
  const there = dataOf(s.channels[g.id] ?? { status: "loading" })?.sessions
  // Of mine, also those in the group that listen in none of its channels: they are in the list beside a channel too.
  const mine = dataOf(s.agents)?.filter((a) => a.online && g.my_sessions.some((x) => x.id === a.id)) ?? []
  const n = there && new Set([...there.filter((x) => x.online), ...mine].map((x) => x.id)).size
  const people = g.members.length === 1 ? t("1 person") : t("{n} people", { n: g.members.length })
  return n === undefined ? people : `${people} · ${n === 1 ? t("1 session online") : t("{n} sessions online", { n })}`
}

function Column({ s, u, dev, at }: View & { at: Place }) {
  const g = at.tab === "groups" && at.group !== undefined ? groupOf(s, at.group) : undefined
  const id = at.key?.startsWith("c:") ? Number(at.key.slice(2)) : undefined
  // Pressing the row that is open brings its chat back over the list of a narrow window.
  const pressed = (e: React.MouseEvent) => (e.target as Element).closest(".row, .ses, .chan, .knock") && setUi({ list: null })
  const find = (
    <div className="list-find">
      <Search text={t("Sessions, people, channels")} kbd={PALETTE_KEYS} onClick={() => setUi({ palette: "" })} />
    </div>
  )
  if (at.tab === "groups")
    return (
      <section className="list" aria-label={g?.name ?? t("Groups")} onClick={pressed}>
        <div className="list-b" key={at.group}>
          {g && (
            <header className="bar">
              <span className="has-menu g-top-l">
                <B cls="g-name" title={g.name} aria-expanded={u.menu?.name === "group"} onClick={() => toggleMenu("group")}>
                  <span className="bar-t">
                    <b>{g.name}</b>
                    <small>{groupLine(s, g)}</small>
                  </span>
                  <I of={ChevronDown} size={16} />
                </B>
              </span>
              {iRun(s, g) && (
                <Ghost label={t("Add a channel")} onClick={() => openSheet({ name: "channel", group: g.id })}>
                  <I of={Plus} size={18} />
                </Ghost>
              )}
            </header>
          )}
          <div className="scroll">
            {g ? (
              <Listed l={s.channels[g.id] ?? { status: "loading" }} again={() => retryChannels(g.id)}>
                <Channels s={s} u={u} dev={dev} g={g} at={at.key} topic={at.topic} />
              </Listed>
            ) : (
              <Listed l={s.groups} again={() => retry("groups")}>
                {null}
              </Listed>
            )}
          </div>
        </div>
        {g && (
          <Menu name="group" label={g.name} cls="g-menu">
            <GroupMenu s={s} g={g} />
          </Menu>
        )}
        <Mine s={s} />
      </section>
    )
  if (at.tab === "sessions")
    return (
      <section className="list" aria-label={t("Sessions")} onClick={pressed}>
        <div className="list-b" key="s">
          <header className="bar">
            <h2>{t("Sessions")}</h2>
            <Key sm onClick={() => openSheet({ name: "new-session" })}>
              <I of={Plus} size={15} w={2.25} />
              {t("New")}
            </Key>
          </header>
          {find}
          <HelperRows s={s} dev={dev} at={at} />
          <div className="scroll">
            {s.agents.status === "loading" && <TabBones />}
            <Listed l={s.agents} again={() => retry("agents")}>
              {dataOf(s.agents)?.length ? <Directory s={s} u={u} dev={dev} at={at.key?.slice(2)} /> : <p className="mem-none">{t("Open a tool on a connected computer")}</p>}
            </Listed>
          </div>
        </div>
        <Mine s={s} />
      </section>
    )
  return (
    <section className="list" aria-label={t("Chats")} onClick={pressed}>
      <div className="list-b" key="c">
        <header className="bar">
          <h2>{t("Chats")}</h2>
          <span className="has-menu">
            <Key sm icon aria-label={t("New")} aria-expanded={u.menu?.name === "plus"} onClick={() => toggleMenu("plus")}>
              <I of={Plus} size={16} w={2.25} />
            </Key>
            <Menu name="plus" label={t("New")} style={{ right: 0, top: 36 }}>
              <Item icon={<I of={MessagesSquare} size={18} />} name={t("New huddle")} onClick={() => openSheet({ name: "temp" })} />
              <Item icon={<I of={UserPlus} size={18} />} name={t("Add a contact")} onClick={() => navigate("/contacts/new")} />
            </Menu>
          </span>
        </header>
        {find}
        <div className="scroll">
          <div className="rows is-top">
            <B cls={`ses ${at.tab === "people" ? "is-on" : ""}`} aria-current={at.tab === "people" ? "page" : undefined} onClick={() => navigate("/contacts")}>
              <span className="ses-i">
                <I of={Users} size={20} />
              </span>
              <span className="ses-t">{t("Contacts")}</span>
              {callsOf(s).length > 0 && <span className="unread">{upTo99(callsOf(s).length)}</span>}
            </B>
          </div>
          <Listed tall l={s.conversations} again={() => retry("conversations")}>
            <ChatRows s={s} dev={dev} at={id} />
          </Listed>
        </div>
      </div>
      <Mine s={s} />
    </section>
  )
}

// ── The chat ─────────────────────────────────────────────────────────────────

/** The face, or the # of a channel, with the name and the line under it. */
const Id = ({ s, sub }: { s: State; sub: Subject }) => (
  <span className="bar-id" key={sub.key}>
    {sub.kind === "g" ? (
      <span className="hash">
        <I of={ChannelMark} size={20} />
      </span>
    ) : sub.helper ? (
      <MateFace of={sub.helper} size={32} />
    ) : sub.x ? (
      <Tile of={sub.x} tool={sub.x.tool} size={32} busy={nowOf(s, sub.x) === "busy"} off={!sub.x.online && !cutOff(s, sub.x)} />
    ) : sub.opening ? (
      <Tile of={{ id: sub.opening.spawn!.id }} tool={sub.opening.tool} size={32} />
    ) : (
      <TalkFace s={s} c={sub.c!} size={32} />
    )}
    <span className="bar-t">
      <b title={sub.name}>
        <Locked c={sub.c} size={16}>
          {sub.name}
        </Locked>
      </b>
      <small title={sub.sub}>{sub.sub}</small>
    </span>
  </span>
)

/** What the key with three dots has. */
function MoreMenu({ s, u, dev, sub }: View & { sub: Subject }) {
  const { c, x } = sub
  if (x) return <SessionMenu s={s} u={u} dev={dev} id={x.id} />
  if (!c || c.id < 0) return null
  return c.kind === "direct" ? (
    <>
      {c.peer && !isMe(s, c.peer.id) && <Item icon={<I of={Users} size={18} />} name={t("View profile")} onClick={() => navigate(personPath(c.peer!.id))} />}
      {chatActs(c).map((a) => (
        <Item key={a.key} icon={<I of={a.icon} size={18} />} name={a.name} red={a.red} onClick={a.run} />
      ))}
    </>
  ) : (
    <ChannelMenu s={s} u={u} dev={dev} id={c.id} />
  )
}

function Chat({ s, u, dev, sub, topic }: View & { sub: Subject; topic: boolean }) {
  const { kind, key } = sub, side = kind === "g" ? "members" : "info", shown = besideShown(u, side, key)
  const has = kind === "g" || !!sub.x || !!sub.helper, some = !!sub.x || (sub.c && sub.c.id > 0)
  return (
    <section className="chat" aria-label={sub.name}>
      <header className="bar">
        <Ghost cls="back-l" label={t("Back to the list")} onClick={() => setUi({ list: location.pathname })}>
          <I of={ChevronLeft} size={20} />
        </Ghost>
        <Id s={s} sub={sub} />
        {!sub.opening && (
          <Ghost label={t("Search conversation")} on={u.seek?.key === key} onClick={() => seek(key)}>
            <I of={Glass} size={18} />
          </Ghost>
        )}
        {kind === "h" && <KeepKey s={s} u={u} dev={dev} sub={sub} />}
        {has && (
          <Ghost label={kind === "g" ? t("Listening sessions") : t("Details")} on={shown && !topic} onClick={() => (topic ? (showBeside(side, key), navigate(parentOf(location.pathname))) : showBeside(side, key, !shown))}>
            <I of={kind === "g" ? Users : PanelRight} size={18} />
          </Ghost>
        )}
        {some && (
          <span className="has-menu">
            <Ghost label={t("More")} aria-expanded={u.menu?.name === "talk"} onClick={() => toggleMenu("talk")}>
              <I of={Ellipsis} size={18} />
            </Ghost>
            <Menu name="talk" label={t("More")} style={{ right: 0, top: 38 }}>
              <MoreMenu s={s} u={u} dev={dev} sub={sub} />
            </Menu>
          </span>
        )}
      </header>
      <Talk key={stayOf(key)} s={s} u={u} sub={sub} dev={dev} branches={kind === "g"} listed={kind === "g" && shown && !topic} head={kind === "h" ? <TopicHead s={s} u={u} dev={dev} sub={sub} /> : undefined} />
    </section>
  )
}

function Topic({ s, u, dev, sub }: View & { sub: Subject }) {
  const shut = () => navigate(parentOf(location.pathname))
  return (
    <aside className="side is-topic" aria-label={t("Topic")} key={stayOf(sub.key)}>
      <header className="bar">
        <span className="bar-t">
          <b title={sub.name}>{sub.name}</b>
          <small>{sub.sub}</small>
        </span>
        <WrapKey s={s} u={u} dev={dev} sub={sub} />
        <Ghost label={t("Close")} onClick={shut}>
          <I of={X} size={18} />
        </Ghost>
      </header>
      <Talk s={s} u={u} sub={sub} dev={dev} slim head={<TopicHead s={s} u={u} dev={dev} sub={sub} />} dock={topicDock({ s, u, dev, sub })} />
    </aside>
  )
}

/** Beside a channel: who listens, its topics, its files. */
function Side({ s, u, dev, sub }: View & { sub: Subject }) {
  const c = sub.c!, open = dataOf(s.channels[c.group!] ?? { status: "loading" })?.topics.filter((x) => x.channel === c.id && x.state === "open").length ?? 0
  return (
    <aside className="side is-who" aria-label={t("Channel details")}>
      <header className="bar">
        <Tabs
          label={t("Filter")}
          value={u.side}
          pick={(side) => setUi({ side })}
          options={[
            ["who", t("Listening sessions")],
            ["topics", t("Topics"), open],
            ["files", t("Files")],
          ]}
        />
        <CloseOver />
      </header>
      <div className="scroll">
        <Swap k={`${c.id}/${u.side}`}>{u.side === "who" ? <Members s={s} u={u} dev={dev} c={c} /> : u.side === "topics" ? <TopicList s={s} u={u} dev={dev} c={c} /> : <FileList s={s} u={u} dev={dev} c={c} />}</Swap>
      </div>
    </aside>
  )
}

/** In place of a chat, or of a topic beside its channel: it is on its way, isn't there, or couldn't be fetched. */
const Missing = ({ found }: { found: Exclude<Found, Subject> }) => (
  <div className="t-box">{found === "loading" ? <Bones n={5} kind="talk" /> : <div className="mem-none is-failed is-mid">{found === "gone" ? <p>{t("Conversation deleted or left")}</p> : <Failed why={found.error} again={found.again} />}</div>}</div>
)
const NoChat = ({ found }: { found: Exclude<Found, Subject> }) => (
  <section className="chat">
    <header className="bar">
      <Ghost cls="back-l" label={t("Back to the list")} onClick={() => setUi({ list: location.pathname })}>
        <I of={ChevronLeft} size={20} />
      </Ghost>
      {found === "loading" && <BarBones />}
    </header>
    <Missing found={found} />
    {found === "loading" && <ComposerBones />}
  </section>
)
const NoTopic = ({ found }: { found: Exclude<Found, Subject> }) => (
  <aside className="side is-topic" aria-label={t("Topic")}>
    <header className="bar">
      <span className="bar-t">
        <b>{t("Topic")}</b>
      </span>
      <Ghost label={t("Close")} onClick={() => navigate(parentOf(location.pathname))}>
        <I of={X} size={18} />
      </Ghost>
    </header>
    <Missing found={found} />
    {found === "loading" && <ComposerBones />}
  </aside>
)

// ── Pages of their own ───────────────────────────────────────────────────────

/** A form with a page to itself: walked away from and come back to, what was filled in is still there. `bare`: its name is on the page. */
const Page = ({ name, bare, children }: { name: string; bare?: boolean; children: ReactNode }) => (
  <section className="chat is-page" aria-label={name}>
    <header className="bar">
      <Ghost label={t("Back")} onClick={() => goUp(parentOf(location.pathname))}>
        <I of={ChevronLeft} size={20} />
      </Ghost>
      <span className="bar-t">
        <b>{!bare && name}</b>
      </span>
    </header>
    <div className="pgx on-d scroll">{children}</div>
  </section>
)

function People({ s, u, dev, at }: View & { at: Place }) {
  const first = dataOf(s.contacts)?.[0]?.id, id = at.person ?? first
  return (
    <>
      <section className="people" aria-label={t("Contacts")}>
        <header className="bar">
          <h2>{t("Contacts")}</h2>
          <Ghost label={t("Add a contact")} on={at.page === "new-contact"} onClick={() => navigate("/contacts/new")}>
            <I of={UserPlus} size={18} />
          </Ghost>
        </header>
        <div className="scroll">
          <Listed tall l={s.contacts} again={() => retry("contacts")}>
            <ContactRows s={s} u={u} dev={dev} at={at.page ? undefined : id} />
          </Listed>
        </div>
      </section>
      {at.page === "new-contact" ? (
        <Page name={t("Add a contact")}>
          <AddContact s={s} u={u} dev={dev} />
        </Page>
      ) : id === undefined ? (
        <section className="chat" />
      ) : (
        <section className="chat person" key={id}>
          <header className="bar is-bare">
            <i className="grow" />
            <span className="has-menu">
              <Ghost label={t("More")} aria-expanded={u.menu?.name === "person"} onClick={() => toggleMenu("person")}>
                <I of={Ellipsis} size={18} />
              </Ghost>
              <Menu name="person" label={t("More")} cls="p-menu">
                <PersonMenu s={s} u={u} dev={dev} id={id} />
              </Menu>
            </span>
          </header>
          {s.offline && <Offline />}
          <PersonPage s={s} u={u} dev={dev} id={id} />
        </section>
      )}
    </>
  )
}

// ── All of it ────────────────────────────────────────────────────────────────

/** Where to go in a place that was opened with nothing picked: its first chat; none, there is nothing to open. */
function firstIn(s: State, at: Place) {
  if (at.key || at.page || at.set || at.tab !== "groups") return undefined
  if (at.group === undefined) return dataOf(s.groups) && "/groups/new"
  const inside = dataOf(s.channels[at.group] ?? { status: "loading" })?.channels.filter((c) => !c.archived)
  const c = inside?.find((x) => x.main) ?? inside?.[0]
  return c && groupPath(at.group, c.id)
}

function Main({ s, u, dev, at }: View & { at: Place }) {
  if (at.page === "new-group")
    return (
      <Page name={t("Add group")}>
        <Part of={rest}>{({ NewGroup }) => <NewGroup s={s} u={u} dev={dev} />}</Part>
      </Page>
    )
  const g = at.group === undefined ? undefined : groupOf(s, at.group)
  const found = at.key && subjectOf(s, at.key), sub = found && isHere(found) ? found : undefined
  const beside = at.topic && subjectOf(s, at.topic)
  return (
    <>
      <Column s={s} u={u} dev={dev} at={at} />
      {at.page === "connect" ? (
        <Page name={t("Connect an assistant")} bare>
          <Part of={connect}>{({ Connect }) => <Connect s={s} u={u} dev={dev} at={at.assistant} />}</Part>
        </Page>
      ) : at.page === "invite" && g ? (
        <Page name={t("Invite to “{group}”", { group: g.name })}>
          <Part of={rest}>{({ InvitePage }) => <InvitePage s={s} u={u} dev={dev} g={g} />}</Part>
        </Page>
      ) : at.tab === "people" ? (
        <People s={s} u={u} dev={dev} at={at} />
      ) : at.tab === "groups" && !g && dataOf(s.groups) ? (
        <section className="chat">
          <p className="mem-none is-failed is-mid">{t("Group dissolved or membership ended")}</p>
        </section>
      ) : !found ? (
        at.tab === "groups" ? (
          <section className="chat" />
        ) : (
          <Nothing s={s} at={at.tab === "chats" ? "chats" : "sessions"} />
        )
      ) : !sub ? (
        <NoChat found={found as Exclude<Found, Subject>} />
      ) : (
        <>
          <Chat s={s} u={u} dev={dev} sub={sub} topic={!!beside} />
          {beside ? isHere(beside) ? <Topic s={s} u={u} dev={dev} sub={beside} /> : <NoTopic found={beside} /> : sub.kind === "g" ? besideShown(u, "members", sub.key) && <Side s={s} u={u} dev={dev} sub={sub} /> : besideShown(u, "info", sub.key) && (sub.helper ? <HelperSide s={s} h={sub.helper} /> : sub.x && <Info s={s} u={u} dev={dev} x={sub.x} />)}
        </>
      )}
    </>
  )
}

/** The menu of a row of the chats, where it was asked for. */
function RowMenu({ s, u }: { s: State; u: View["u"] }) {
  const { name = "", x = 0, y = 0 } = u.menu ?? {}, id = Number(/^chat:(\d+)$/.exec(name)?.[1])
  const c = id ? conversationOf(s, id) : undefined
  return c ? (
    <Menu key={name} name={name} label={t("More")} cls="c-menu" style={{ left: x, top: y }}>
      {chatActs(c).map((a) => (
        <Item key={a.key} icon={<I of={a.icon} size={18} />} name={a.name} red={a.red} onClick={a.run} />
      ))}
    </Menu>
  ) : null
}

function Dialog({ s, u, dev, sheet, SHEETS }: View & { sheet: Sheet; SHEETS: Rest["SHEETS"] }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- each form takes its own sheet, and this one is the one it is named by
  const { title, back, Body, cls } = SHEETS[sheet.name] as any, x = { s, u, dev, sheet }
  return (
    <Modal title={title(x)} cls={cls} back={back?.(x)}>
      <Body {...x} />
    </Modal>
  )
}

const lostOver = (close: () => void) => (x: ReactNode) => (
  <Modal bare title={t("Page failed to load")} onClose={close}>
    {x}
  </Modal>
)

/** `at`: the place that is open; `over`: settings open over it. */
export function Desk({ s, u, dev, at: named, over }: View & { at: Place; over?: Place }) {
  // Without a group in the address, the one that was open last.
  const asked = named.tab === "groups" && named.group === undefined && !named.page ? { ...named, group: shownGroup(s)?.id } : named
  const band = useBand(), first = firstIn(s, asked), at = (over && first && placeOf(first)) || asked
  useEffect(() => {
    if (!first || over) return
    if (getUi().list === location.pathname) setUi({ list: first })
    navigate(first, { replace: true })
  }, [first, over])
  useEffect(() => void (at.tab === "sessions" ? (refreshList("agents"), refreshList("devices")) : at.tab === "groups" ? refreshList("groups") : refreshList("contacts")), [at.tab, at.group])
  // The row of what is open is in sight, however long the list is.
  const listed = `${s.agents.status} ${s.conversations.status} ${at.group === undefined ? "" : s.channels[at.group]?.status} ${s.contacts.status}`
  useEffect(() => document.querySelectorAll(":is(.list, .people) .scroll [aria-current=page]:not(.ses)").forEach((x) => x.scrollIntoView({ block: "nearest" })), [at.key, at.person, listed])
  const g = over?.group === undefined ? undefined : groupOf(s, over.group)
  const narrow = band === "small", open = !!at.key || !!at.page || at.person !== undefined
  return (
    <div className={`win main ${band === "small" ? "is-small" : band === "mid" ? "is-mid" : ""} ${narrow && (u.list === location.pathname || !open) ? "is-list" : ""}`}>
      <Rail s={s} u={u} at={at} />
      <Main s={s} u={u} dev={dev} at={at} />
      <RowMenu s={s} u={u} />
      {over && <Part of={rest} lost={lostOver(shutSet)}>{({ Settings, GroupSet }) => (over.tab === "me" ? <Settings s={s} u={u} dev={dev} part={over.set!} /> : g && <GroupSet s={s} u={u} dev={dev} g={g} part={over.set!} />)}</Part>}
      {u.sheet && <Part of={rest} lost={lostOver(closeSheet)}>{({ SHEETS }) => <Dialog s={s} u={u} dev={dev} sheet={u.sheet!} SHEETS={SHEETS} />}</Part>}
      {u.palette !== null && <Palette s={s} q={u.palette} dev={dev} />}
      {u.view && !u.view.at && <Viewer dev={dev} view={u.view} />}
      <Look s={s} u={u} dev={dev} />
    </div>
  )
}
