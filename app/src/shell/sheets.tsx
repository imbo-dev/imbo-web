import { useState, type ComponentType, type ReactNode } from "react"
import { ReachForm } from "@/assistants/reach"
import { SendTo } from "@/chat/composer"
import { MessageSheet, PartForm } from "@/chat/held"
import { isHere, subjectOf } from "@/chat/subject"
import { BringForm, bringTitle } from "@/channel/bring"
import { channelBack, ChannelForm, channelTitle, SectionForm } from "@/channel/forms"
import { Hears, Mate } from "@/channel/hears"
import { Locked } from "@/channel/locked"
import { ChannelMenu } from "@/channel/menu"
import { conversationOf, conversationTitle, dataOf, nameOf } from "@/data/store"
import { ForwardForm } from "@/forward/form"
import { ImageForm } from "@/forward/image"
import { RecordView } from "@/forward/record"
import { whence } from "@/forward/said"
import { t } from "@/i18n"
import { runsOn } from "@/lib/model"
import { Plus } from "@/new/plus"
import { SessionForm } from "@/new/session"
import { TempForm } from "@/new/temp"
import { ReportForm } from "@/people/report"
import { ShareForm } from "@/people/share"
import { FaceForm } from "@/session/face"
import { SessionMenu } from "@/session/menu"
import { SessionModel } from "@/session/model"
import { RenameForm } from "@/session/rename"
import { DeleteForm } from "@/settings/delete"
import { EmailForm } from "@/settings/email"
import { Act } from "@/ui/frame"
import { I } from "@/ui/icons"
import type { SheetOf, View } from "@/ui/props"
import { closeSheet, type Sheet } from "@/ui/state"
import { chatActs } from "./lists"

// Every dialog there is, by name: on a wide window it stands in the middle, on a phone it comes from the bottom.

type Name = Sheet["name"]
/** `head`: the title as it is drawn, where it has more to it. `back`: from a page of it to the one before. `cls`: of the dialog. `bare`: a sheet of a phone without a title, or with one of its own. */
type Form<N extends Name> = { title: (x: SheetOf<N>) => string; head?: (x: SheetOf<N>) => ReactNode; back?: (x: SheetOf<N>) => (() => void) | undefined; Body: ComponentType<SheetOf<N>>; cls?: string; bare?: boolean }

const named = (x: View, id: number) => {
  const c = conversationOf(x.s, id)
  return c ? (c.kind === "channel" ? "# " : "") + conversationTitle(c) : ""
}
/** A channel's name with its lock, if it has one. */
const locked = (x: View, id: number) => {
  const c = conversationOf(x.s, id)
  return (
    c?.viewers && (
      <Locked c={c} size={18}>
        # {conversationTitle(c)}
      </Locked>
    )
  )
}
const titleOf = (x: View, agent: string) => dataOf(x.s.agents)?.find((a) => a.id === agent)?.title ?? ""

export const SHEETS: { [N in Name]: Form<N> } = {
  plus: { title: () => t("New"), Body: Plus, bare: true },
  "new-session": { title: () => t("New session"), Body: SessionForm, bare: true },
  temp: { title: () => t("New huddle"), Body: TempForm },
  channel: { title: channelTitle, back: channelBack, Body: ChannelForm },
  section: { title: ({ sheet }) => (sheet.id === undefined ? t("Add a section") : t("Rename section")), Body: SectionForm },
  face: { title: () => t("Change picture"), Body: FaceForm, cls: "is-faces" },
  rename: { title: () => t("Rename"), Body: RenameForm },
  reach: { title: () => t("Sessions it can ask"), Body: ReachForm },
  image: { title: () => t("Save as image"), Body: ImageForm, cls: "is-shot" },
  forward: { title: () => t("Forward to"), Body: ForwardForm, cls: "is-fwd" },
  record: { title: ({ sheet }) => whence(sheet.message.forward!.source), Body: RecordView, cls: "is-rec" },
  report: { title: ({ sheet }) => t("Report {name}", { name: sheet.person }), Body: ReportForm },
  share: { title: ({ s, sheet }) => t("Sessions visible to {name}", { name: nameOf(s, sheet.account) ?? "" }), Body: ShareForm },
  email: { title: () => t("Change email"), Body: EmailForm },
  "delete-account": { title: () => t("Delete account"), Body: DeleteForm },
  bring: { title: bringTitle, Body: BringForm },
  chat: {
    title: (x) => named(x, x.sheet.id),
    Body: ({ s, sheet }) => {
      const c = conversationOf(s, sheet.id)
      return c ? chatActs(c).map((a) => <Act key={a.key} icon={<I of={a.icon} />} name={a.name} red={a.red} onClick={() => (closeSheet(), a.run())} />) : null
    },
  },
  message: { title: () => t("the messages"), Body: MessageSheet, bare: true },
  part: { title: () => t("Select text"), Body: PartForm },
  "channel-menu": { title: (x) => named(x, x.sheet.id), head: (x) => locked(x, x.sheet.id), Body: ({ sheet, ...x }) => <ChannelMenu {...x} id={sheet.id} /> },
  "session-menu": { title: (x) => titleOf(x, x.sheet.agent), Body: ({ sheet, ...x }) => <SessionMenu {...x} id={sheet.agent} /> },
  model: {
    title: () => t("Model"),
    Body: ({ s, dev, sheet }) => {
      const found = dataOf(s.agents)?.find((a) => a.id === sheet.agent), [x, setX] = useState(found)
      // Closed meanwhile, it stays as it was last seen, and what is picked says why it can't be.
      if (found && found !== x && runsOn(s, found)) setX(found)
      return x ? (
        <div className="md is-sheet">
          <SessionModel x={x} dev={dev} />
        </div>
      ) : null
    },
  },
  hears: { title: (x) => named(x, x.sheet.id), head: (x) => locked(x, x.sheet.id), Body: Hears },
  mate: { title: (x) => titleOf(x, x.sheet.session), Body: Mate },
  "send-to": {
    title: () => t("To"),
    Body: ({ s, sheet }) => {
      const sub = subjectOf(s, sheet.key)
      return isHere(sub) ? <SendTo s={s} sub={sub} /> : null
    },
  },
}
