import { useRef, type CSSProperties, type ReactNode } from "react"
import { ChevronRight, Eye, EyeOff, Lock, Users } from "lucide-react"
import type { Conversation, Group, Member } from "@/data/contract"
import { dataOf, isMe, runsIt, seersIn, type State } from "@/data/store"
import { t } from "@/i18n"
import { B, Fold, Key } from "@/ui/bits"
import { Avatar } from "@/ui/faces"
import { Finder, flip, split, type Part } from "@/ui/finder"
import { I } from "@/ui/icons"
import { Modes } from "@/people/parts"

// Who a channel is for (prototype/parts/9-seen.js, RULE-SEEN-001): everyone in its group, or only those picked. The owner and
// the admins see every channel without being picked, and only they change it. `viewers` is null for everyone.

type Viewers = number[] | null

/** Up to `n` of them by name; `all`: there are more, so these are the first two and it says how many there are. */
function some(who: Member[], n = 3) {
  const crowd = who.length > n
  return { list: (crowd ? who.slice(0, 2) : who).map((m) => m.name).join(t(", ")), all: crowd ? who.length : undefined }
}
const hasAdmins = (g: Group) => g.members.some((m) => m.role === "admin" && m.id !== g.owner?.id)
/** Those picked who don't see it anyway. */
const pickedOf = (g: Group, viewers: number[]) => viewers.flatMap((id) => g.members.find((m) => m.id === id && !runsIt(g, m)) ?? [])

/** Who it is for, in the form of a channel: on to the page where that is chosen. */
export function SeenChip({ g, viewers, disabled, onClick }: { g: Group; viewers: Viewers; disabled: boolean; onClick: () => void }) {
  const { list, all } = some(viewers ? pickedOf(g, viewers) : [], 2)
  const says = !viewers ? t("Everyone in the group") : all ? t("{list} and others, {n} in all", { list, n: all }) : list || (hasAdmins(g) ? t("Owner and admins only") : t("Owner only|visibility"))
  return (
    <B cls="chip is-who" aria-label={`${t("Visibility")} ${says}`} title={says} disabled={disabled} onClick={onClick}>
      <I of={viewers ? Lock : Users} size={16} />
      <span>{says}</span>
      <I of={ChevronRight} size={16} />
    </B>
  )
}

/** What saving it does to those who come to see it or don't any more; nothing where nobody does. */
function afterOf(s: State, g: Group, c: Conversation, viewers: Viewers): [cls: string, icon: typeof Eye, says: string] | undefined {
  const [was, now] = [c.viewers, viewers].map((v) => seersIn(g, v).filter((m) => m.active))
  const out = was.filter((m) => !now.includes(m)), more = now.filter((m) => !was.includes(m))
  if (out.length) {
    const { list, all: n } = some(out), theirs = dataOf(s.channels[g.id] ?? { status: "loading" })?.sessions.filter((x) => x.online && c.listening?.includes(x.id) && out.some((m) => m.id === x.account_id)) ?? [], m = theirs.length
    const says = n
      ? m === 0
        ? t("{list} ({n} total) · Access and local history removed", { n, list })
        : m === 1
          ? t("{list} ({n} total) · Access and local history removed. 1 session stops listening.", { n, list })
          : t("{list} ({n} total) · Access and local history removed. {m} sessions stop listening.", { n, list, m })
      : m === 0
        ? t("{list} · Access and local history removed", { list })
        : m === 1
          ? t("{list} · Access and local history removed. 1 session stops listening.", { list })
          : t("{list} · Access and local history removed. {n} sessions stop listening.", { list, n: m })
    return ["is-warning", EyeOff, says]
  }
  if (c.viewers && !viewers) return ["is-info", Eye, t("Group-wide access including history")]
  if (!more.length) return undefined
  const { list, all: n } = some(more)
  return ["is-info", Eye, n ? t("{list} ({n} total) · History visible, marked read", { n, list }) : t("{list} · History visible, marked read", { list })]
}
/** Said before a channel that is there is saved. */
export function SeenAfter({ s, g, c, viewers }: { s: State; g: Group; c: Conversation; viewers: Viewers }) {
  const now = afterOf(s, g, c, viewers), kept = useRef(now)
  // As it folds away it still says what it said.
  if (now) kept.current = now
  const [cls, icon, says] = kept.current ?? ["is-info", Eye, ""]
  return (
    <Fold open={!!now}>
      <div className={`seen-n notice ${cls}`} role="status">
        <I of={icon} size={18} />
        <span>{says}</span>
      </div>
    </Fold>
  )
}

/** Who sees it without being picked: me, and whoever else runs the group. */
function always(s: State, top: Member[]) {
  const others = top.filter((m) => !isMe(s, m.id)), n = top.length
  if (!others.length) return t("Always visible to you as owner")
  return n > 3 ? t("Owner and admins always have access ({n}, including you and {name})", { name: others[0].name, n }) : t("Owner and admins always have access (you and {list})", { list: others.map((m) => m.name).join(t(", ")) })
}

/** The page where it is chosen. `picked`: those picked before, there again when it goes back to them. `children`: what else is said before the key. */
type PageProps = { s: State; g: Group; viewers: Viewers; picked: number[]; onChange: (viewers: Viewers) => void; children: ReactNode; done: string; busy: boolean; onDone: () => void }
export function SeenPage({ s, g, viewers, picked, onChange, children, done, busy, onDone }: PageProps) {
  const on = viewers ?? picked, top = g.members.filter((m) => runsIt(g, m)).sort((a, b) => Number(isMe(s, b.id)) - Number(isMe(s, a.id)))
  const rest = g.members.filter((m) => !runsIt(g, m) && (m.active || on.includes(m.id)))
  const parts: Part[] = [{ id: "people", name: t("People"), groups: [["", rest.map((m) => ({ id: `p:${m.id}`, name: m.name, face: (n) => <Avatar name={m.name} src={m.avatar_url} size={n} /> }))]] }]
  return (
    <div className="make is-seen" style={{ "--rows": rest.length } as CSSProperties}>
      <Modes
        label={t("Visibility")}
        value={viewers ? "some" : "all"}
        options={[
          ["all", t("Everyone in the group"), t("Includes future members")],
          ["some", t("Selected members"), t("Hidden from others")],
        ]}
        pick={(k) => (k === "some") === !viewers && onChange(k === "all" ? null : picked)}
      />
      <Fold open={!!viewers}>
        <div className="seen-w">
          <p>
            {top.slice(0, 3).map((m) => (
              <Avatar key={m.id} name={m.name} src={m.avatar_url} size={24} />
            ))}
            <span>{always(s, top)}</span>
          </p>
          {rest.length ? (
            <Finder parts={parts} picked={pickedOf(g, on).map((m) => `p:${m.id}`)} onPick={(id) => viewers && onChange(flip(viewers, split([id]).accounts[0]))} place={t("Find members")} />
          ) : (
            <p className="mem-none">{t("No other members")}</p>
          )}
        </div>
      </Fold>
      {children}
      <footer>
        <small>{viewers && !pickedOf(g, viewers).length && (hasAdmins(g) ? t("Default: owner and admins only") : t("Default: owner only"))}</small>
        <Key look="send" busy={busy} onClick={onDone}>
          {done}
        </Key>
      </footer>
    </div>
  )
}
