import { Archive, Hash, RotateCcw, UserMinus, UserPlus, Users, type LucideIcon } from "lucide-react"
import type { Message, Someone } from "@/data/contract"
import { isMe, type State } from "@/data/store"
import { t } from "@/i18n"

/** Something that happened in a chat, in a line of the page's own; nothing for a kind this version doesn't know. */
export function eventOf(s: State, m: Message): { icon: LucideIcon; text: string } | undefined {
  const e = m.event
  if (!e) return undefined
  const mine = (x: Someone) => x.account !== undefined && isMe(s, x.account)
  const all = (list: Someone[]) => list.map((x) => (mine(x) ? t("You") : x.name)).join(t(", "))
  const by = e.by ? all([e.by]) : ""
  const who = all(e.accounts) || by
  const sessions = all(e.sessions), group = e.group?.name ?? ""
  switch (e.kind) {
    case "migrated":
      return { icon: Hash, text: t("This group has channels now. What was said before is in General") }
    case "joined":
      return e.accounts.some(mine) ? { icon: Users, text: t("You joined the group") } : { icon: UserPlus, text: t("{who} joined the group", { who }) }
    // A session taken out by whoever's it is; with someone who left, theirs go without saying.
    case "left":
      return { icon: UserMinus, text: !e.accounts.length && sessions ? t("{who} left", { who: sessions }) : m.conversation.kind === "channel" ? t("{who} left the group", { who }) : t("{who} left", { who }) }
    case "removed":
      // Told to the one it happened to, in the chat with whoever did it.
      if (e.group) return { icon: UserMinus, text: e.by && mine(e.by) ? t("You took {who} out of “{group}”", { who, group }) : t("{who} took you out of “{group}”", { who: by, group }) }
      return { icon: UserMinus, text: sessions ? t("{who} isn't here any more", { who: sessions }) : t("{who} was taken out of the group", { who }) }
    case "dissolved":
      return { icon: Users, text: !e.by ? t("“{group}” was dissolved because its owner deleted their account", { group }) : mine(e.by) ? t("You dissolved “{group}”", { group }) : t("{who} dissolved “{group}”", { who: by, group }) }
    case "created":
      return { icon: Hash, text: t("{who} made this channel", { who: by }) }
    case "archived":
      return { icon: Archive, text: t("Archived: nothing more can be said here until it's restored") }
    case "restored":
      return { icon: RotateCcw, text: t("Restored") }
    // Someone else's session comes with whoever's it is: the session says it.
    case "pulled":
      return { icon: UserPlus, text: t("{who} came in and can read what's above", { who: sessions || who }) }
    case "reopened":
      return { icon: RotateCcw, text: t("Reopened") }
    case "moved":
      return { icon: Hash, text: t("Now a channel of {group}", { group: m.conversation.group?.name ?? "" }) }
  }
  return undefined
}
