import { useState, type ReactNode } from "react"
import { Flag } from "lucide-react"
import type { ReportReason } from "@/data/contract"
import { ApiError } from "@/data/layer"
import { block, isBlocked, report } from "@/data/store"
import { t } from "@/i18n"
import { B, Key, Oops, Tick, useTry } from "@/ui/bits"
import { useDirty } from "@/ui/frame"
import { I } from "@/ui/icons"
import type { SheetOf } from "@/ui/props"
import { doneWith, toast } from "@/ui/state"
import { inWords, Modes } from "./parts"

export function ReportForm({ s, sheet }: SheetOf<"report">): ReactNode {
  const { account, person: name, group } = sheet, blocked = isBlocked(s, account)
  const [why, setWhy] = useState<ReportReason>(), [text, setText] = useState(""), [also, setAlso] = useState(true)
  const { error, busy, run } = useTry()
  useDirty(!!why || !!text.trim())
  const go = () =>
    why &&
    run(async () => {
      let again = false
      try {
        await inWords(
          () => report(account, why, text.trim() || undefined, group),
          (e) => (e.status === 429 ? t("You've sent too many reports today. Try again tomorrow.") : undefined),
        )
      } catch (e) {
        again = e instanceof ApiError && e.type === "/errors/already-reported"
        if (!again) throw e
      }
      if (also && !blocked) await block(account)
      doneWith(sheet)
      toast(again ? t("You already reported {name}. The Imbo team handles it within 24 hours.", { name }) : t("Report sent. Thanks for telling us."), "success")
    })
  return (
    <form
      className="make"
      onSubmit={(e) => {
        e.preventDefault()
        void go()
      }}
    >
      <Modes
        label={t("Why are you reporting them")}
        value={why}
        pick={setWhy}
        options={[
          ["spam", t("Spam")],
          ["harassment", t("Harassment")],
          ["inappropriate_avatar", t("Inappropriate picture or name")],
          ["other", t("Something else")],
        ]}
      />
      <label className="well focus-ring is-field make-text">
        <textarea rows={2} placeholder={t("Anything to add (optional)")} aria-label={t("Details")} value={text} readOnly={busy} maxLength={500} onChange={(e) => setText(e.target.value)} />
      </label>
      {!blocked && (
        <B cls="line is-low" role="checkbox" aria-checked={also} onClick={() => setAlso(!also)}>
          <Tick on={also} />
          <span className="line-t">
            <b>{t("Block them too")}</b>
          </span>
        </B>
      )}
      <Oops>{error}</Oops>
      <footer>
        <small>
          <I of={Flag} size={15} />
          <span>{t("Their last 20 messages go with it. We handle it within 24 hours. They aren't told.")}</span>
        </small>
        <Key look="send" type="submit" busy={busy} disabled={!why}>
          {t("Report")}
        </Key>
      </footer>
    </form>
  )
}
