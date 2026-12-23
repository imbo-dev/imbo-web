import type { Ask, MyAgent } from "@/data/contract"
import { nowOf, openAsks, waitsForMe, type State } from "@/data/store"
import { plain } from "@/lib/markdown"
import { t } from "@/i18n"

/** What an open card asks, in a line. */
function askLine(a: Ask) {
  const files = a.content.files?.length ?? 0
  if (a.about === "command") return t("Wants to run a command, waiting for your OK")
  if (a.about === "edit") return files === 1 ? t("Wants to change 1 file, waiting for your OK") : t("Wants to change {n} files, waiting for your OK", { n: files })
  return t("Has something to ask, waiting for your OK")
}
const STUCK = { login: () => t("Sign in again on the computer"), other: () => t("Waiting for you at the computer") }

/** The line under the name of a session that waits for me: what it is stuck on, what it asks, or what it last said. */
export function waitLine(s: State, a: MyAgent): { text: string; tone: "stuck" | "asks" | "said" } | undefined {
  if (!waitsForMe(s, a)) return
  if (nowOf(s, a) === "stuck") return { text: STUCK[a.stuck_on ?? "other"](), tone: "stuck" }
  const asked = openAsks(s, a.id).at(-1)
  if (asked) return { text: askLine(asked), tone: "asks" }
  const said = (a.last && plain(a.last.body)) || a.last?.files.map((f) => f.name).join(t(", ")) || t(a.unread === 1 ? "{n} new reply" : "{n} new replies", { n: a.unread })
  return { text: said, tone: "said" }
}

const DOES = {
  command: (what?: string) => (what ? t("Running {what}", { what }) : t("Running a command")),
  edit: (what?: string) => (what ? t("Changing {what}", { what }) : t("Changing a file")),
  read: (what?: string) => (what ? t("Reading {what}", { what }) : t("Reading a file")),
  search: (what?: string) => (what ? t("Looking for {what}", { what }) : t("Searching")),
  other: (what?: string) => (what ? t("Using {what}", { what }) : t("Using a tool")),
}
/** What a session that works is busy with, when its tool says. */
export const doingLine = (s: State, a: MyAgent) => (nowOf(s, a) === "busy" && a.doing ? DOES[a.doing.about](a.doing.text?.slice(0, 120).replace(/\s+/g, " ").trim()) : undefined)
/** The same, or only that it's busy. */
export const doingOf = (s: State, a: MyAgent) => doingLine(s, a) ?? t("Busy now")
