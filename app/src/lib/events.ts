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
      return { icon: ChannelMark, text: t("This group has channels now. What was said before is in General") }
    case "joined":
      return e.accounts.some(mine) ? { icon: Users, text: t("You joined the group") } : { icon: UserPlus, text: t("{who} joined the group", { who }) }
    // A session taken out by whoever's it is; with someone who left, theirs go without saying.
    case "left":
      if (!e.accounts.length && sessions) return { icon: SessionIcon, text: t("{who} left", { who: sessions }) }
      return { icon: UserMinus, text: m.conversation.kind === "channel" ? t("{who} left the group", { who }) : t("{who} left", { who }) }
    case "removed":
      // Told to the one it happened to, in the chat with whoever did it.
      if (e.group) return { icon: UserMinus, text: e.by && mine(e.by) ? t("You took {who} out of “{group}”", { who, group }) : t("{who} took you out of “{group}”", { who: by, group }) }
      return sessions ? { icon: SessionIcon, text: t("{who} isn't here any more", { who: sessions }) } : { icon: UserMinus, text: t("{who} was taken out of the group", { who }) }
    case "dissolved":
      return { icon: Users, text: !e.by ? t("“{group}” was dissolved because its owner deleted their account", { group }) : mine(e.by) ? t("You dissolved “{group}”", { group }) : t("{who} dissolved “{group}”", { who: by, group }) }
    case "created":
      return { icon: ChannelMark, text: t("{who} made this channel", { who: by }) }
    case "archived":
      return { icon: Archive, text: t("Archived: nothing more can be said here until it's restored") }
    case "restored":
      return { icon: RotateCcw, text: t("Restored") }
    // Someone else's session comes with whoever's it is: of those two the session says it.
    case "pulled": {
      if (e.seen === "shared") return { icon: Users, text: t("Now the whole group can see this channel, including what was said before") }
      if (e.seen === "added" && crowd) return { icon: UserPlus, text: t("{n} people, {list} among them, came in and can read what's above", crowd) }
      const owners = conversationOf(s, m.conversation.id)?.sessions?.map((x) => x.account_id), alone = owners ? all(e.accounts.filter((x) => !owners.includes(x.account!))) : ""
      return { icon: sessions ? SessionIcon : UserPlus, text: t("{who} came in and can read what's above", { who: [sessions, alone].filter(Boolean).join(t(", ")) || who }) }
    }
    // Said to those who still see the channel, not to whom it is about.
    case "unseen":
      if (e.seen === "limited") return { icon: Lock, text: t("Now only people who were picked can see this channel") }
      return { icon: UserMinus, text: crowd ? t("{n} people, {list} among them, can't see this channel any more", crowd) : t("{list} can't see this channel any more", { list: who }) }
    case "reopened":
      return { icon: RotateCcw, text: t("Reopened") }
    case "moved":
      return { icon: ChannelMark, text: t("Now a channel of {group}", { group: m.conversation.group?.name ?? "" }) }
  }
  return undefined
}
