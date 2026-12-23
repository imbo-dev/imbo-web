import { useState, type FormEvent, type ReactNode } from "react"
import { Eye, Pencil } from "lucide-react"
import type { MyAgent } from "@/data/contract"
import { dataOf, renameSession } from "@/data/store"
import { t } from "@/i18n"
import { toolName } from "@/lib/format"
import { Key, Oops, useTry } from "@/ui/bits"
import { useDirty } from "@/ui/frame"
import { I } from "@/ui/icons"
import type { SheetOf } from "@/ui/props"
import { doneWith, type Sheet } from "@/ui/state"

/** The most characters a name can have (API-073). */
const MOST = 200

function Form({ x, sheet }: { x: MyAgent; sheet: Sheet }) {
  const given = x.tool_title === x.title ? "" : x.title, own = x.tool_title ?? toolName(x.tool)
  const [text, setText] = useState(given)
  const { error, busy, run } = useTry()
  const name = text.trim(), changed = name !== given
  useDirty(changed)
  const send = async (e: FormEvent) => {
    e.preventDefault()
    if (changed && (await run(() => renameSession(x.id, name)))) doneWith(sheet)
  }
  return (
    <form className="make" onSubmit={(e) => void send(e)}>
      <label className="well focus-ring is-field ch-name">
        <I of={Pencil} size={18} />
        <input data-first value={text} maxLength={MOST} placeholder={own} aria-label={t("Name")} autoComplete="off" enterKeyHint="done" onChange={(e) => setText(e.target.value)} />
      </label>
      <Oops>{error}</Oops>
      <footer>
        <small>
          <I of={Eye} size={15} />
          <span>{t("The contacts and groups that can see this session see this name instead of the tool's title, {tool}. Leave it empty to use {tool} again.", { tool: own })}</span>
        </small>
        <Key look="send" type="submit" busy={busy} disabled={!changed}>
          {t("Save")}
        </Key>
      </footer>
    </form>
  )
}
export function RenameForm({ s, sheet }: SheetOf<"rename">): ReactNode {
  const x = dataOf(s.agents)?.find((a) => a.id === sheet.agent)
  return x ? <Form x={x} sheet={sheet} /> : <p className="mem-none">{t("It isn't there any more.")}</p>
}
