import { useEffect, type ReactNode } from "react"
import { ChevronLeft, ChevronRight, Ellipsis, Plus, Search as Glass, UserPlus, Users } from "lucide-react"
import { HelperInfo } from "@/assistants/info"
import { HelperRows } from "@/assistants/rows"
import { infoPath, metOf } from "@/assistants/steps"
import { Channels } from "@/channel/channels"
import { Locked } from "@/channel/locked"
import { mayWrap, topicDock, TopicHead, WrapKey } from "@/channel/topic"
import { ComposerBones, Whom } from "@/chat/composer"
import { isHere, subjectOf, type Found, type Subject } from "@/chat/subject"
import { Talk } from "@/chat/talk"
import { Look } from "@/chat/look"
import { Viewer } from "@/chat/viewer"
import type { Group } from "@/data/contract"
import { callsOf, chatsShown, cutOff, dataOf, folderOf, groupOf, iRun, newsOf, nowOf, pendingTotal, questionsTotal, refreshList, retry, retryChannels, stayOf, waitingTotal, type State } from "@/data/store"
import { t } from "@/i18n"
import { runsOn } from "@/lib/model"
import { goUp, groupPath, groupSetPath, navigate, parentOf, placeOf, type Place } from "@/lib/router"
import { AddContact } from "@/people/add"
import { ContactRows } from "@/people/contacts"
import { PersonPage } from "@/people/person"
import { ModelLine } from "@/session/model"
import { B, BarBones, Bones, cut, Edges, Failed, Ghost, layer, Offline, Slot, Stay, Swap, TabBones, upTo99, useStay } from "@/ui/bits"
import { MateFace, TalkFace, Tile } from "@/ui/faces"
import { BottomSheet } from "@/ui/frame"
import { ChannelIcon, ChannelMark, ChannelSolid, ChatIcon, ChatSolid, I, MeIcon, MeSolid, SessionIcon, SessionSolid } from "@/ui/icons"
import { Part } from "@/ui/part"
import { Covered, type View } from "@/ui/props"
import { openSheet, setUi, type Sheet } from "@/ui/state"
import { groupLine, Listed } from "./desk"
import { NoChats, NoGroups, NoSessions } from "./empty"
import { GroupKeys } from "./groups"
import { ChatRows, Directory } from "./lists"
import { Palette } from "./palette"
import { connect, rest, type Rest } from "./parts"

// The app on a phone (prototype/screens/p-main.js): four tabs at the bottom with the key that starts something between
// them, pages pushed over them from the right, and sheets from the bottom. What is pushed comes from the address: a page
// and every one it is under (`parentOf`).

const Head = ({ title, children }: { title: string; children?: ReactNode }) => (
  <header className="ph">
    <h1>{title}</h1>
    {children}
  </header>
)
const Lost = ({ s }: { s: State }) => (
  <Slot on={s.offline}>
    <Offline />
  </Slot>
)
const find = () => setUi({ palette: "" })
const Find = () => (
  <Ghost label={t("Search")} onClick={find}>
    <I of={Glass} size={24} />
  </Ghost>
)
const Back = () => (
  <B cls="back" aria-label={t("Back")} onClick={() => goUp(parentOf(location.pathname))}>
    <I of={ChevronLeft} size={26} />
  </B>
)

// ── The tabs ─────────────────────────────────────────────────────────────────

type TabId = "sessions" | "groups" | "chats" | "me"
const tabOf = (at: Place): TabId => (at.tab === "people" ? "chats" : at.tab)

function Tabs({ s, now, group }: { s: State; now: TabId; group?: number }) {
  const all: [TabId, string, ReactNode, ReactNode, number, string][] = [
    ["sessions", t("Sessions"), <I of={SessionIcon} size={24} />, <I of={SessionSolid} size={24} />, waitingTotal(s), "/sessions"],
    ["groups", t("Channels"), <I of={ChannelIcon} size={24} />, <I of={ChannelSolid} size={24} />, dataOf(s.groups)?.reduce((n, g) => n + newsOf(s, g).count, 0) ?? 0, group === undefined ? "/groups" : groupPath(group)],
    ["chats", t("Chats"), <I of={ChatIcon} size={24} />, <I of={ChatSolid} size={24} />, pendingTotal(s) + callsOf(s).length, "/chats"],
    ["me", t("Me"), <I of={MeIcon} size={24} />, <I of={MeSolid} size={24} />, questionsTotal(s), "/settings"],
  ]
  const at = all.findIndex(([id]) => id === now)
  const tab = ([id, name, line, solid, n, to]: (typeof all)[number]) => (
    <button key={id} type="button" className="focus-ring" aria-current={now === id ? "page" : undefined} aria-label={n ? t("{name}, {n} unread", { name, n }) : name} onClick={() => navigate(to)}>
      <span key={now === id ? "on" : "off"}>
        {now === id ? solid : line}
        {n > 0 && <em className="unread">{upTo99(n)}</em>}
      </span>
      {name}
    </button>
  )
  return (
    <div className="ptabs">
      <nav aria-label={t("Destination")} style={{ "--at": at, "--past": at > 1 ? 1 : 0 } as React.CSSProperties}>
        <i />
        {all.slice(0, 2).map(tab)}
        <button type="button" className="key is-send focus-ring" aria-label={t("New")} onClick={() => openSheet({ name: "plus" })}>
          <I of={Plus} size={26} w={2.25} />
        </button>
        {all.slice(2).map(tab)}
      </nav>
    </div>
  )
}

/** My groups down the left, the channels of one of them beside it. */
function Groups({ s, u, dev, g }: View & { g: Group }) {
  // The one shown for being the first is still the one shown once another comes before it.
  useEffect(() => {
    if (u.last.group !== String(g.id)) setUi(({ last }) => ({ last: { ...last, group: String(g.id) } }))
  }, [u.last.group, g.id])
  return (
    <div className="pg">
      <nav className="prail" aria-label={t("Groups")}>
        <GroupKeys s={s} now={g.id} size={48} go={(path) => navigate(path, { replace: true })}>
          <B cls="rail-add" aria-label={t("Add group")} onClick={() => navigate("/groups/new")}>
            <I of={Plus} size={22} />
          </B>
        </GroupKeys>
      </nav>
      <section className="pg-c" aria-label={g.name}>
        <Swap k={String(g.id)} how={cut} cls="is-full">
          <header>
            <B cls="g-name" onClick={() => navigate(groupSetPath(g.id))}>
              <span className="bar-t">
                <b>{g.name}</b>
                <small>{groupLine(s, g)}</small>
              </span>
              <I of={ChevronRight} size={18} />
            </B>
            {iRun(s, g) && (
              <B cls="back" aria-label={t("Add a channel")} onClick={() => openSheet({ name: "channel", group: g.id })}>
                <I of={Plus} size={24} />
              </B>
            )}
          </header>
          <Lost s={s} />
          <div className="pscroll">
            <Listed l={s.channels[g.id] ?? { status: "loading" }} again={() => retryChannels(g.id)}>
              <Channels s={s} u={u} dev={dev} g={g} />
            </Listed>
          </div>
        </Swap>
      </section>
    </div>
  )
}

/** Another tab is just there; from the chats to the contacts is one step in, as pages are. */
const between = (a: string, b: string) => (a === "chats" && b === "people" ? "push" : a === "people" && b === "chats" ? "pop" : "cut")

function Root({ s, u, dev, at, under }: View & { at: Place; under: boolean }) {
  const groups = dataOf(s.groups), left = Number(u.last.group)
  const g = groups?.find((x) => x.id === at.group) ?? (at.group === undefined ? groups?.find((x) => x.id === left) : undefined) ?? groups?.[0]
  const inGroups = at.tab === "groups" && !!g
  const tab: Record<Place["tab"], () => ReactNode> = {
    sessions: () => (
      <>
        <Head title={t("Sessions")}>{(dataOf(s.agents)?.length !== 0 || metOf(s).length > 0) && <Find />}</Head>
        <Lost s={s} />
        <div className="pscroll" key="s">
          {s.agents.status === "loading" && <TabBones />}
          <Listed l={s.agents} again={() => retry("agents")}>
            <HelperRows s={s} dev={dev} at={at} />
            {dataOf(s.agents)?.length ? <Directory s={s} u={u} dev={dev} /> : <NoSessions s={s} />}
          </Listed>
        </div>
      </>
    ),
    groups: () =>
      g ? (
        <Groups s={s} u={u} dev={dev} g={g} />
      ) : (
        <>
          <Head title={t("Channels")} />
          <Lost s={s} />
          <div className="pscroll">
            <Listed l={s.groups} again={() => retry("groups")}>
              <NoGroups />
            </Listed>
          </div>
        </>
      ),
    chats: () => (
      <>
        <Head title={t("Chats")}>
          <span className="has-n">
            <Ghost label={t("Contacts")} onClick={() => navigate("/contacts")}>
              <I of={Users} size={24} />
            </Ghost>
            {callsOf(s).length > 0 && <em className="unread">{upTo99(callsOf(s).length)}</em>}
          </span>
          {(s.conversations.status !== "ready" || chatsShown(s).length > 0) && <Find />}
        </Head>
        <Lost s={s} />
        <div className="pscroll" key="c">
          <Listed tall l={s.conversations} again={() => retry("conversations")}>
            {chatsShown(s).length ? <ChatRows s={s} dev={dev} /> : <NoChats s={s} />}
          </Listed>
        </div>
      </>
    ),
    people: () => (
      <>
        <header className="ph is-sub">
          <Back />
          <h1>{t("Contacts")}</h1>
          <Ghost label={t("Add a contact")} onClick={() => navigate("/contacts/new")}>
            <I of={UserPlus} size={24} />
          </Ghost>
        </header>
        <Lost s={s} />
        <div className="pscroll" key="k">
          <Listed tall l={s.contacts} again={() => retry("contacts")}>
            <ContactRows s={s} u={u} dev={dev} />
          </Listed>
        </div>
      </>
    ),
    me: () => (
      <>
        <Head title={t("Me")} />
        <Lost s={s} />
        <div className="pscroll me">
          <Part of={rest}>{({ Settings }) => <Settings s={s} u={u} dev={dev} part={[]} />}</Part>
        </div>
      </>
    ),
  }
  return (
    <div className={`root ${under ? "is-under" : ""} ${inGroups ? "is-groups" : ""}`} inert={under}>
      <Swap k={at.tab} how={between} cls="is-full">
        {tab[at.tab]()}
      </Swap>
      <Tabs s={s} now={tabOf(at)} group={g?.id} />
    </div>
  )
}

// ── Pages ────────────────────────────────────────────────────────────────────

/** A page with a name and what is on it. `bare`: what is on it scrolls by itself; `s`: what it shows is kept up to date, and offline it may be old. */
const Plain = ({ title, bare, s, children }: { title: string; bare?: boolean; s?: State; children: ReactNode }) => (
  <section className="page" aria-label={title || undefined}>
    <header className="ph is-chat is-plain">
      <Back />
      <span className="bar-t">
        <b>{title}</b>
      </span>
    </header>
    {s && <Lost s={s} />}
    {bare ? children : <div className="pscroll">{children}</div>}
  </section>
)

const lostPage = (x: ReactNode) => (
  <Plain title="" bare>
    {x}
  </Plain>
)

const more = ({ c, x, helper }: Subject) => (helper ? navigate(infoPath(helper.id)) : x ? openSheet({ name: "session-menu", agent: x.id }) : c?.kind === "direct" ? navigate(`${location.pathname}/who`) : c && openSheet({ name: "channel-menu", id: c.id }))

function ChatPage({ s, u, dev, sub }: View & { sub: Subject }) {
  const { c, x, kind, key } = sub, topic = kind === "t", keyed = topic && (c?.state === "open" || mayWrap(s, sub)), model = x && runsOn(s, x)
  return (
    <section className="page" aria-label={sub.name}>
      <header className="ph is-chat">
        <Back />
        {kind === "g" ? (
          <span className="hash">
            <I of={ChannelMark} size={24} />
          </span>
        ) : sub.helper ? (
          <MateFace of={sub.helper} size={32} />
        ) : x ? (
          <Tile of={x} tool={x.tool} size={32} busy={nowOf(s, x) === "busy"} off={!x.online && !cutOff(s, x)} />
        ) : sub.opening ? (
          <Tile of={{ id: sub.opening.spawn!.id }} tool={sub.opening.tool} size={32} />
        ) : (
          c && <TalkFace s={s} c={c} size={32} />
        )}
        <span className="bar-t">
          <b>
            <Locked c={c} size={16}>
              {sub.name}
            </Locked>
          </b>
          {c && kind !== "s" ? (
            <Whom s={s} u={u} sub={sub} dev={dev} />
          ) : model ? (
            <ModelLine x={x} now={model} />
          ) : (
            <small>{[x?.project?.name ?? (sub.opening && folderOf(s, sub.opening)), x?.device_name].filter(Boolean).join(" · ") || sub.sub}</small>
          )}
        </span>
        {keyed ? (
          <WrapKey s={s} u={u} dev={dev} sub={sub} />
        ) : (
          !sub.opening &&
          (x || sub.helper || (c && c.id > 0)) && (
            <B cls="back" aria-label={sub.helper ? t("Details") : c?.kind === "direct" ? t("View profile") : t("More")} onClick={() => more(sub)}>
              <I of={Ellipsis} size={24} />
            </B>
          )
        )}
      </header>
      <Talk key={stayOf(key)} s={s} u={u} sub={sub} dev={dev} branches={kind === "g"} head={topic || kind === "h" ? <TopicHead s={s} u={u} dev={dev} sub={sub} /> : undefined} dock={topic ? topicDock({ s, u, dev, sub }) : undefined} />
    </section>
  )
}
const Missing = ({ found }: { found: Exclude<Found, Subject> }) =>
  found === "loading" ? (
    <section className="page">
      <header className="ph is-chat">
        <Back />
        <BarBones />
      </header>
      <div className="t-box">
        <Bones n={5} kind="talk" />
      </div>
      <ComposerBones phone />
    </section>
  ) : (
    <Plain title="">
      <div className="mem-none is-failed is-mid">{found === "gone" ? <p>{t("Conversation deleted or left")}</p> : <Failed why={found.error} again={found.again} />}</div>
    </Plain>
  )

function Page({ s, u, dev, at }: View & { at: Place }) {
  const x = { s, u, dev }, g = at.group === undefined ? undefined : groupOf(s, at.group)
  if (at.page === "new-group")
    return (
      <Plain title={t("Add group")} bare>
        <div className="pscroll pgx on-p">
          <Part of={rest}>{({ NewGroup }) => <NewGroup {...x} />}</Part>
        </div>
      </Plain>
    )
  if (at.page === "new-contact")
    return (
      <Plain title={t("Add a contact")} bare>
        <div className="pscroll pgx on-p">
          <AddContact {...x} />
        </div>
      </Plain>
    )
  if (at.page === "connect")
    return (
      <Plain title="" bare>
        <div className="pscroll pgx on-p">
          <Part of={connect}>{({ Connect }) => <Connect {...x} at={at.assistant} />}</Part>
        </div>
      </Plain>
    )
  if (at.person !== undefined)
    return (
      <Plain title="" s={s}>
        <PersonPage {...x} id={at.person} />
      </Plain>
    )
  if (at.tab === "me")
    return (
      <Part of={rest} lost={lostPage}>
        {({ Settings, settingsTitle }) => (
          <Plain title={settingsTitle(s, at.set!)} s={s}>
            <Settings {...x} part={at.set!} />
          </Plain>
        )}
      </Part>
    )
  if (at.page === "invite" || at.set)
    return !g ? (
      <Plain title="">
        <Listed l={s.groups} again={() => retry("groups")}>
          <p className="mem-none">{t("Group dissolved or membership ended")}</p>
        </Listed>
      </Plain>
    ) : at.set?.[0] === "sessions" ? (
      <Part of={rest} lost={lostPage}>
        {({ MinePage, mineTitle }) => (
          <Plain title={mineTitle(s, g)} bare s={s}>
            <div className="pscroll pgx on-p">
              <MinePage s={s} g={g} />
            </div>
          </Plain>
        )}
      </Part>
    ) : at.set ? (
      <Plain title={g.name} bare s={s}>
        <Part of={rest}>{({ GroupSet }) => <GroupSet {...x} g={g} part={at.set!} />}</Part>
      </Plain>
    ) : (
      <Plain title={t("Invite to “{group}”", { group: g.name })} bare>
        <div className="pscroll pgx on-p">
          <Part of={rest}>{({ InvitePage }) => <InvitePage {...x} g={g} />}</Part>
        </div>
      </Plain>
    )
  if (at.group !== undefined && !g && dataOf(s.groups))
    return (
      <Plain title="">
        <p className="mem-none is-failed is-mid">{t("Group dissolved or membership ended")}</p>
      </Plain>
    )
  const found = subjectOf(s, (at.topic ?? at.key)!)
  if (!isHere(found)) return <Missing found={found} />
  if (!at.who || (at.tab === "sessions" && !found.helper)) return <ChatPage {...x} sub={found} />
  if (found.helper)
    return (
      <Plain title={t("Details")} s={s}>
        <div className="info on-page">
          <HelperInfo key={found.key} s={s} h={found.helper} dev={dev} />
        </div>
      </Plain>
    )
  const peer = found.c?.peer?.id
  return <Plain title="" s={s}>{peer !== undefined && <PersonPage {...x} id={peer} />}</Plain>
}

/** The tab an address is in, and the pages over it, the lowest first. */
export function stackOf(path: string) {
  const over: { path: string; at: Place }[] = []
  for (let p = path; ; p = parentOf(p)) {
    const at = placeOf(p)!
    if (!(at.key || at.page || at.person !== undefined || at.set?.length || (at.tab === "groups" && at.set))) return { root: at, over }
    over.unshift({ path: p, at })
  }
}

function PhoneSheet({ s, u, dev, sheet, SHEETS }: View & { sheet: Sheet; SHEETS: Rest["SHEETS"] }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- each form takes its own sheet, and this one is the one it is named by
  const { title, head, back, Body, bare } = SHEETS[sheet.name] as any, x = { s, u, dev, sheet }
  return (
    <BottomSheet k={sheet.name} title={bare ? undefined : title(x)} head={head?.(x) || undefined} back={back?.(x)}>
      <Body {...x} />
    </BottomSheet>
  )
}

// The browser slid its own picture of the page away already, as Safari does when it is swiped back: no second slide.
addEventListener(
  "popstate",
  (e) => {
    if (!(e as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition) return
    const { classList } = document.documentElement
    classList.add("is-slid")
    setTimeout(() => classList.remove("is-slid"), 500)
  },
  true,
)

export function Mobile({ s, u, dev, path }: View & { path: string }) {
  const { root, over } = stackOf(path), x = { s, u, dev }
  const pages = useStay(
    over.map(({ path, at }, i) => ({ key: keyOf(path, at), cls: i < over.length - 1 ? "is-under" : "is-top", node: <Covered.Provider value={i < over.length - 1}><Page {...x} at={at} /></Covered.Provider> })),
    480,
  )
  useEffect(() => void (root.tab === "sessions" ? (refreshList("agents"), refreshList("devices")) : root.tab === "groups" ? refreshList("groups") : root.tab === "me" ? refreshList("devices") : refreshList("contacts")), [root.tab, root.group])
  return (
    <div className="mob">
      <Root {...x} at={root} under={over.length > 0} />
      {pages.map(layer)}
      <Stay on={u.palette !== null} ms={480}>
        <section className="page" aria-label={t("Jump to")}>
          <Palette s={s} q={u.palette ?? ""} dev={dev} />
        </section>
      </Stay>
      <Stay on={!!u.sheet}>{u.sheet && <Part of={rest} lost={(x) => <BottomSheet k="lost">{x}</BottomSheet>}>{({ SHEETS }) => <PhoneSheet {...x} sheet={u.sheet!} SHEETS={SHEETS} />}</Part>}</Stay>
      <Stay on={!!u.view && !u.view.at} ms={240}>
        {u.view && <Viewer dev={dev} view={u.view} />}
      </Stay>
      <Look s={s} u={u} dev={dev} />
      <Edges is={u.crop || u.view?.at ? "is-look" : u.view ? "is-view" : u.sheet ? "is-dim" : ""} />
    </div>
  )
}
/** The page stays the same one when the first message gives a chat its number, and when what is connected gets its own. */
const keyOf = (path: string, at: Place) => (at.assistant ? "connect/" : at.tab === "groups" && at.set && at.set[0] !== "sessions" ? groupSetPath(at.group!) : (at.topic ?? at.key) && !at.set && !at.who ? `${at.tab}/${stayOf((at.topic ?? at.key)!)}` : path)
