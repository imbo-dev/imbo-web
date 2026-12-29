import { useRef } from "react"
import { ArrowRight, CircleAlert, Clock } from "lucide-react"
import { dataOf, getState, openTemp, retry, type ThreadKey } from "@/data/store"
import { t } from "@/i18n"
import { chatPath, navigate } from "@/lib/router"
import { Bones, Failed, Key, useTry } from "@/ui/bits"
import { choices, Finder, flip, split } from "@/ui/finder"
import { useDirty, useKept } from "@/ui/frame"
import { I } from "@/ui/icons"
import type { SheetOf } from "@/ui/props"
import { closeSheet, getUi } from "@/ui/state"
import { clearFiles, dropsOn, filesOf, First } from "./first"

const KEY: ThreadKey = "a:+temp"

/** A huddle (prototype/screens/d-more.js): what it is about, and who gets it. */
export function TempForm({ s, dev, sheet }: SheetOf<"temp">) {
  const [made, put, drop] = useKept("temp", { text: "", pick: [] as string[] })
  const { error, busy, run, clear } = useTry()
  // One number for all tries: a lost answer doesn't open it twice.
  const cid = useRef(crypto.randomUUID())
  const files = filesOf(s, KEY), text = made.text.trim(), n = made.pick.length
  useDirty(!!text || n > 0 || !!s.attachments[KEY]?.length)
  const change = (x: Partial<typeof made>) => (clear(), put(x))
  const ready = !!text && n > 0 && !files.waits
  const go = () => {
    if (!ready || busy) return
    void run(async () => {
      const { sessions, accounts } = split(made.pick)
      const id = await openTemp(text, sessions, accounts, files.up, cid.current)
      if (id === undefined) return
      drop()
      clearFiles(getState(), KEY)
      if (getUi().sheet !== sheet) return
      closeSheet()
      navigate(chatPath(`c:${id}`))
    })
  }
  const late = [s.agents, s.contacts].find((l) => l.status === "error")
  return (
    <div className="make" {...dropsOn(KEY)}>
      <First s={s} k={KEY} text={made.text} rows={dev === "p" ? 2 : 3} place={t("First message names group")} busy={busy} onText={(text) => change({ text })} onGo={go} />
      <div className="make-row">
        <span>{t("Participants")}</span>
        {late?.status === "error" ? (
          <Failed why={late.error.message} again={() => void Promise.all([retry("agents"), retry("contacts")])} />
        ) : dataOf(s.agents) && dataOf(s.contacts) ? (
          <Finder parts={choices(s)} picked={made.pick} onPick={(id) => change({ pick: flip(made.pick, id) })} place={t("Sessions or people")} none={t("No eligible recipients")} />
        ) : (
          <Bones kind="list" n={4} />
        )}
      </div>
      <footer>
        {error ? (
          <small className="oops" role="alert">
            <I of={CircleAlert} size={15} />
            <span>{error}</span>
          </small>
        ) : (
          <small>
            <I of={Clock} size={15} />
            <span>{n === 1 ? t("1 recipient · Hides after 1 day idle") : n ? t("{n} recipients · Hides after 1 day idle", { n }) : t("Selected only · Hides after 1 day idle")}</span>
          </small>
        )}
        <Key look="send" busy={busy} disabled={!ready} onClick={go}>
          {t("Start huddle")}
          <I of={ArrowRight} size={16} />
        </Key>
      </footer>
    </div>
  )
}
