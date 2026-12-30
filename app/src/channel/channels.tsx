import { type ReactNode } from "react"
import { createPortal } from "react-dom"
import { BellOff, ChevronDown, ChevronRight, Pencil, Plus } from "lucide-react"
import type { Conversation, Group } from "@/data/contract"
import { conversationTitle, foldSection, iRun, retryChannels, ringing, type ThreadKey, joinsOf } from "@/data/store"
import { t } from "@/i18n"
import { groupPath, groupSetPath, navigate } from "@/lib/router"
import { B, Bones, Cut, Failed, Fold, Ghost, upTo99 } from "@/ui/bits"
import { Avatar } from "@/ui/faces"
import { Menu } from "@/ui/frame"
import { useHold } from "@/ui/hold"
import { ChannelMark, I } from "@/ui/icons"
import type { View } from "@/ui/props"
import { openSheet, toggleMenu, type Dev } from "@/ui/state"
import { Locked } from "./locked"
import { ChannelMenu } from "./menu"

// A group's channels by section, the topics still open under the channel they hang in (prototype/parts/7-channels.js).

type RowProps = { dev: Dev; id: number; held: boolean; on: boolean; cls: string; name: string; label: string; go: () => void; children: ReactNode }
function Row({ dev, id, held, on, cls, name, label, go, children }: RowProps) {
  const press = useHold(go, (at) => (dev === "p" ? openSheet({ name: "channel-menu", id }) : toggleMenu(`chan:${id}`, at)))
  return (
    <button type="button" className={`chan state-layer focus-ring ${cls} ${held ? "is-held" : ""}`} title={name} aria-label={label} aria-current={on ? "page" : undefined} {...press}>
      {children}
    </button>
  )
}

/** Something in it I haven't seen, unless it is silenced; what I marked unread stays so. */
const fresh = (c: Conversation, muted: boolean) => !!c.marked_unread || (!muted && c.notify !== "none" && c.unread > 0 && (c.kind === "channel" || !!c.joined))
/** How many there are to write. None where I was only just let in or marked it unread myself, and none where it is silenced. */
const countOf = (c: Conversation, silent: boolean) => (silent ? 0 : c.unread)
/** The same in words, with how many of them name me. */
const newsIn = (c: Conversation, silent: boolean) => {
  const n = countOf(c, silent)
  if (!n) return [t("New messages")]
  return [n === 1 ? t("1 new message") : t("{n} new messages", { n }), c.at > 0 && (c.at === 1 ? t("1 mention") : t("{n} mentions", { n: c.at }))]
}
/** What a screen reader is told of a row: its name, then how it stands. */
const told = (...words: (string | false)[]) => words.filter(Boolean).join(t(", "))
/** At the end of a row that has something new: how many, blue if they ring and grey if they don't, or only a dot. */
const Count = ({ c, silent }: { c: Conversation; silent: boolean }) => {
  const n = countOf(c, silent)
  return (
    <span className={`unread ${!n ? "is-dot" : ringing(c) ? "" : "is-muted"}`} title={told(...newsIn(c, silent))}>
      {n > 0 && upTo99(n)}
    </span>
  )
}

function Channel({ s, u, dev, g, c, at, topic, topics }: View & { g: Group; c: Conversation; at?: ThreadKey; topic?: ThreadKey; topics: Conversation[] }) {
  const key = `c:${c.id}` as const, on = at === key, up = on && topics.some((x) => topic === `c:${x.id}`), name = conversationTitle(c)
  const muted = g.muted || c.notify === "none", isNew = !on && fresh(c, g.muted), draft = !on && !!s.drafted[key]?.trim()
  return (
    <>
      <Row
        dev={dev}
        id={c.id}
        held={u.menu?.name === `chan:${c.id}`}
        on={on && !up}
        cls={`${on ? (up ? "is-up" : "is-on") : ""} ${isNew ? "is-new" : ""} ${muted ? "is-muted" : ""}`}
        name={name}
        label={told(t("Channel {name}", { name }), ...(isNew ? newsIn(c, muted) : []), !!c.viewers && t("Selected members only"), draft && t("Has a draft"), muted && t("Muted"))}
        go={() => navigate(groupPath(g.id, c.id))}
      >
        <I of={ChannelMark} size={17} />
        <span>
          <Locked c={c}>{name}</Locked>
        </span>
        {draft && <I of={Pencil} size={14} className="drafted" />}
        {isNew && <Count c={c} silent={muted} />}
        {muted && <I of={BellOff} size={14} />}
      </Row>
      {topics.map((x) => {
        const open = topic === `c:${x.id}`, isNew = !open && fresh(x, g.muted), silent = g.muted || x.notify === "none", name = x.title || t("Untitled topic")
        return (
          <Row
            key={x.id}
            dev={dev}
            id={x.id}
            held={u.menu?.name === `chan:${x.id}`}
            on={open}
            cls={`is-topic is-in ${open ? "is-on" : ""} ${isNew ? "is-new" : ""}`}
            name={name}
            label={told(t("Topic {title}", { title: name }), ...(isNew ? newsIn(x, silent) : []))}
            go={() => navigate(groupPath(g.id, c.id, `c:${x.id}`))}
          >
            <i className="elbow" />
            <span>{name}</span>
            {isNew && <Count c={x} silent={silent} />}
          </Row>
        )
      })}
    </>
  )
}

/** The channels of a group, by section, each with its open topics under it. `at`, `topic`: what is open beside them. */
export function Channels({ s, u, dev, g, at, topic }: View & { g: Group; at?: ThreadKey; topic?: ThreadKey }) {
  const l = s.channels[g.id] ?? { status: "loading" }
  if (l.status === "loading") return <Bones kind="list" />
  if (l.status === "error") return <Failed why={l.error.message} again={() => retryChannels(g.id)} />
  const { sections, channels, topics } = l.data, runs = iRun(s, g)
  const knocks = runs ? joinsOf(s, g) : [], first = knocks[0]?.from
  const asking = (name: string) => (knocks.length > 1 ? t("{n} join requests|bar", { name, n: knocks.length }) : t("{name} requests access", { name }))
  const menu = u.menu?.name ?? "", held = dev === "d" && Number(/^chan:(\d+)$/.exec(menu)?.[1])
  return (
    <div className="chans">
      {first && (
        <B cls="knock notice is-info is-in" data-flip="knock" title={asking(first.name)} onClick={() => navigate(groupSetPath(g.id, "members"))}>
          <Avatar name={first.name} src={first.avatar_url} size={22} />
          <Cut name={first.name} say={asking} />
          <I of={ChevronRight} size={15} />
        </B>
      )}
      {[undefined, ...sections].map((x) => {
        const list = channels.filter((c) => !c.archived && (x ? c.section === x.id : !sections.some((y) => y.id === c.section)))
        const folded = !!x && s.folded.includes(x.id)
        return x || list.length ? (
          <section key={x?.id ?? "top"}>
            {x && (
              <header className="cat" data-flip={`cat:${x.id}`}>
                <B aria-expanded={!folded} title={x.name} onClick={() => foldSection(x.id)}>
                  <span>{x.name}</span>
                  <I of={ChevronDown} size={13} />
                </B>
                {runs && (
                  <Ghost xs label={t("Add a channel to {section}", { section: x.name })} onClick={() => openSheet({ name: "channel", group: g.id, section: x.id })}>
                    <I of={Plus} size={15} />
                  </Ghost>
                )}
              </header>
            )}
            {list.map((c) => {
              const inside = topics.filter((y) => y.channel === c.id && y.state !== "closed")
              return (
                <Fold key={c.id} flip={`chan:${c.id}`} open={!folded || at === `c:${c.id}` || [c, ...inside].some((y) => fresh(y, g.muted))}>
                  <Channel s={s} u={u} dev={dev} g={g} c={c} at={at} topic={topic} topics={inside} />
                </Fold>
              )
            })}
          </section>
        ) : null
      })}
      {!!held &&
        createPortal(
          <Menu key={menu} name={menu} label={t("More")} cls="c-menu" style={{ left: u.menu!.x, top: u.menu!.y }}>
            <ChannelMenu s={s} u={u} dev={dev} id={held} />
          </Menu>,
          document.querySelector(".win")!,
        )}
    </div>
  )
}
