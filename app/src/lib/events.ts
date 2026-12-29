import { Archive, Lock, RotateCcw, UserMinus, UserPlus, Users, type LucideIcon } from "lucide-react"
import type { Message, Someone } from "@/data/contract"
import { conversationOf, isMe, type State } from "@/data/store"
import { t } from "@/i18n"
import { ChannelMark, SessionIcon } from "@/ui/icons"

/** Something that happened in a chat, in a line of the page's own; nothing for a kind this version doesn't know. */
export function eventOf(s: State, m: Message): { icon: LucideIcon; text: string } | undefined {
  const e = m.event
  if (!e) return undefined
  const mine = (x: Someone) => x.account !== undefined && isMe(s, x.account)
  const all = (list: Someone[]) => list.map((x) => (mine(x) ? t("You") : x.name)).join(t(", "))
  const by = e.by ? all([e.by]) : ""
  const who = all(e.accounts) || by, crowd = e.accounts.length > 3 && { n: e.accounts.length, list: all(e.accounts.slice(0, 2)) }
  const sessions = all(e.sessions), group = e.group?.name ?? ""
  switch (e.kind) {
    case "migrated":
      return { icon: ChannelMark, text: t("History in General") }
    case "joined":
      return e.accounts.some(mine) ? { icon: Users, text: t("You joined") } : { icon: UserPlus, text: t("{who} joined", { who }) }
    // A session taken out by whoever's it is; with someone who left, theirs go without saying.
    case "left":
      if (!e.accounts.length && sessions) return { icon: SessionIcon, text: t("{who} left", { who: sessions }) }
      return { icon: UserMinus, text: m.conversation.kind === "channel" ? t("{who} left|group", { who }) : t("{who} left", { who }) }
    case "removed":
      // Told to the one it happened to, in the chat with whoever did it.
      if (e.group) return { icon: UserMinus, text: e.by && mine(e.by) ? t("You removed {who} from “{group}”", { who, group }) : t("{who} removed you from “{group}”", { who: by, group }) }
      return sessions ? { icon: SessionIcon, text: t("{who} left this chat", { who: sessions }) } : { icon: UserMinus, text: t("Removed from group: {who}", { who }) }
    case "dissolved":
      return { icon: Users, text: !e.by ? t("Owner’s account deleted. “{group}” dissolved.", { group }) : mine(e.by) ? t("You dissolved “{group}”", { group }) : t("{who} dissolved “{group}”", { who: by, group }) }
    case "created":
      return { icon: ChannelMark, text: t("{who} created this channel", { who: by }) }
    case "archived":
      return { icon: Archive, text: t("Archived · Restorable") }
    case "restored":
      return { icon: RotateCcw, text: t("Restored") }
    // Someone else's session comes with whoever's it is: of those two the session says it.
    case "pulled": {
      if (e.seen === "shared") return { icon: Users, text: t("Group-wide access including history") }
      if (e.seen === "added" && crowd) return { icon: UserPlus, text: t("{list} ({n} total) joined and can read earlier messages", crowd) }
      const owners = conversationOf(s, m.conversation.id)?.sessions?.map((x) => x.account_id), alone = owners ? all(e.accounts.filter((x) => !owners.includes(x.account!))) : ""
      return { icon: sessions ? SessionIcon : UserPlus, text: t("{who} joined and can read earlier messages", { who: [sessions, alone].filter(Boolean).join(t(", ")) || who }) }
    }
    // Said to those who still see the channel, not to whom it is about.
    case "unseen":
      if (e.seen === "limited") return { icon: Lock, text: t("Now restricted") }
      return { icon: UserMinus, text: crowd ? t("Access removed for {list} ({n} total)", crowd) : t("Access removed for {list}", { list: who }) }
    case "reopened":
      return { icon: RotateCcw, text: t("Reopened") }
    case "moved":
      return { icon: ChannelMark, text: t("Now a channel of {group}", { group: m.conversation.group?.name ?? "" }) }
  }
  return undefined
}
