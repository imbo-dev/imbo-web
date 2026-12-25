import { type ReactNode } from "react"
import { createPortal } from "react-dom"
import { BellOff, ChevronDown, ChevronRight, Pencil, Plus } from "lucide-react"
import type { Conversation, Group } from "@/data/contract"
import { conversationTitle, foldSection, iRun, retryChannels, ringing, type ThreadKey, joinsOf } from "@/data/store"
import { t } from "@/i18n"
import { groupPath, groupSetPath, navigate } from "@/lib/router"
import { B, Bones, Cut, Failed, Fold, Ghost } from "@/ui/bits"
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
/** What a screen reader is told of a row: its name, then how it stands. */
const told = (name: string, c: Conversation, n: number, isNew: boolean, ...more: (string | false)[]) =>
  [name, n > 0 ? (c.notify === "all" ? (n === 1 ? t("1 new message") : t("{n} new messages", { n })) : n === 1 ? t("1 mention") : t("{n} mentions", { n })) : isNew && t("New messages"), ...more].filter(Boolean).join(t(", "))
const Count = ({ c, n }: { c: Conversation; n: number }) => (
  <span className="unread" title={c.notify === "all" ? t("New messages") : t("Mentions you")}>
    {n}
  </span>
)

function Channel({ s, u, dev, g, c, at, topic, topics }: View & { g: Group; c: Conversation; at?: ThreadKey; topic?: ThreadKey; topics: Conversation[] }) {
  const key = `c:${c.id}` as const, on = at === key, up = on && topics.some((x) => topic === `c:${x.id}`), name = conversationTitle(c)
  const muted = g.muted || c.notify === "none", isNew = !on && fresh(c, g.muted), n = isNew && !g.muted ? ringing(c) : 0, draft = !on && !!s.drafted[key]?.trim()
  return (
    <>
      <Row
        dev={dev}
        id={c.id}
        held={u.menu?.name === `chan:${c.id}`}
        on={on && !up}
        cls={`${on ? (up ? "is-up" : "is-on") : ""} ${isNew ? "is-new" : ""} ${isNew && !n ? "has-dot" : ""} ${muted ? "is-muted" : ""}`}
        name={name}
        label={told(t("Channel {name}", { name }), c, n, isNew, !!c.viewers && t("Only people who were picked can see it"), draft && t("Has a draft"), muted && t("Muted"))}
        go={() => navigate(groupPath(g.id, c.id))}
      >
        <I of={ChannelMark} size={17} />
        <span>
          <Locked c={c}>{name}</Locked>
        </span>
        {draft && <I of={Pencil} size={14} className="drafted" />}
        {n > 0 ? <Count c={c} n={n} /> : muted && <I of={BellOff} size={14} />}
      </Row>
      {topics.map((x) => {
        const open = topic === `c:${x.id}`, isNew = !open && fresh(x, g.muted), n = isNew && !g.muted ? ringing(x) : 0, name = x.title || t("Untitled topic")
        return (
          <Row
            key={x.id}
            dev={dev}
            id={x.id}
            held={u.menu?.name === `chan:${x.id}`}
            on={open}
            cls={`is-topic is-in ${open ? "is-on" : ""} ${isNew ? "is-new" : ""}`}
            name={name}
            label={told(t("Topic {title}", { title: name }), x, n, isNew)}
            go={() => navigate(groupPath(g.id, c.id, `c:${x.id}`))}
          >
            <i className="elbow" />
            <span>{name}</span>
            {n > 0 && <Count c={x} n={n} />}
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
  const asking = (name: string) => (knocks.length > 1 ? t("{n} people want to join|bar", { name, n: knocks.length }) : t("{name} wants to join", { name }))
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
