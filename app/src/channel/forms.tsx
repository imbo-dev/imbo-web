import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react"
import { Archive, Bell, ChevronDown, Folder, Trash2 } from "lucide-react"
import type { Conversation } from "@/data/contract"
import { changeChannel, conversationOf, conversationTitle, createChannel, createSection, dataOf, groupOf, removeSection, renameSection, takesViewers } from "@/data/store"
import { t } from "@/i18n"
import { groupPath, navigate } from "@/lib/router"
import { B, Key, onArrows, Oops, sideOf, Swap, useHeight, useTry } from "@/ui/bits"
import { choices, Finder, flip, split } from "@/ui/finder"
import { Sure, useDirty } from "@/ui/frame"
import { ChannelMark, I } from "@/ui/icons"
import type { SheetOf } from "@/ui/props"
import { doneWith, setUi } from "@/ui/state"
import { archive } from "./menu"
import { SeenAfter, SeenChip, SeenPage } from "./seen"

// Making a channel or a section, and changing one (prototype/parts/7-channels.js, 9-groups.js, 9-seen.js).

/** As the server counts them: characters. */
const NAME = 40
const ABOUT = 200
/** The same people, in whatever order; null is everyone. */
const sameAs = (a: number[] | null, b: number[] | null) => (a && b ? a.length === b.length && a.every((x) => b.includes(x)) : a === b)

type FieldProps = { first?: boolean; icon?: ReactNode; cls?: string; label: string; place?: string; value: string; max: number; onText: (text: string) => void; onEnter: () => void }
const Field = ({ first, icon, cls = "", label, place = label, value, max, onText, onEnter }: FieldProps) => (
  <label className={`well focus-ring is-field ch-name ${cls}`}>
    {icon}
    <input
      data-first={first ? "" : undefined}
      placeholder={place}
      aria-label={label}
      value={value}
      maxLength={max}
      autoComplete="off"
      onChange={(e) => onText(e.target.value)}
      onKeyDown={(e: KeyboardEvent) => e.key === "Enter" && !e.nativeEvent.isComposing && onEnter()}
    />
  </label>
)

export function channelTitle({ s, sheet }: SheetOf<"channel">) {
  const c = sheet.id === undefined ? undefined : conversationOf(s, sheet.id)
  if (sheet.seen === "alone") return t("Who can see “{name}”", { name: c ? conversationTitle(c) : "" })
  return sheet.seen ? t("Visible to") : sheet.id === undefined ? t("Add a channel") : t("Edit channel")
}
const turnTo = (sheet: SheetOf<"channel">["sheet"], seen?: "page") => setUi({ sheet: { ...sheet, seen } })
/** From who it is for back to the rest of the form. */
export const channelBack = ({ sheet }: SheetOf<"channel">) => (sheet.seen === "page" ? () => turnTo(sheet) : undefined)
const GROW = { overflow: "clip" }

/** A new channel, or with `id` one that is there. */
export function ChannelForm(x: SheetOf<"channel">) {
  const c = x.sheet.id === undefined ? undefined : conversationOf(x.s, x.sheet.id)
  return x.sheet.id !== undefined && !c ? <p className="mem-none">{t("It isn't there any more.")}</p> : <Channel {...x} c={c} />
}
function Channel({ s, dev, sheet, c }: SheetOf<"channel"> & { c?: Conversation }) {
  const inside = dataOf(s.channels[sheet.group] ?? { status: "loading" }), sections = inside?.sections ?? []
  // A new one goes under the first section unless it was asked for in another.
  const was = { name: c ? conversationTitle(c) : "", about: c?.about ?? "", section: c ? sections.find((x) => x.id === c.section)?.id : (sheet.section ?? sections[0]?.id) }
  const [name, setName] = useState(was.name), [about, setAbout] = useState(was.about), [section, setSection] = useState(was.section)
  const [picked, setPicked] = useState<string[]>([]), [asking, setAsking] = useState(false), { error, busy, run, clear } = useTry()
  // `only`: who it is for once that was touched here, null for everyone. Another admin may change it meanwhile. `chosen`: those picked last.
  const g = groupOf(s, sheet.group), [only, setOnly] = useState<number[] | null>(), [chosen, setChosen] = useState<number[]>()
  const viewers = only === undefined ? (c?.viewers ?? null) : only
  const says = name.trim(), n = picked.length, other = only !== undefined && !sameAs(only, c?.viewers ?? null)
  useDirty(name !== was.name || about !== was.about || n > 0 || other)
  const box = useRef<HTMLDivElement>(null), seen = !!sheet.seen, before = useRef(seen)
  useHeight(box, GROW)
  // What was pressed has gone with its page.
  useEffect(() => {
    if (before.current !== seen) box.current!.querySelector<HTMLElement>(seen ? ".swap-i .mode[aria-checked='true']" : ".swap-i .is-who")?.focus({ preventScroll: true })
    before.current = seen
  }, [seen])

  const alone = sheet.seen === "alone", after = c && g && <SeenAfter s={s} g={g} c={c} viewers={viewers} />
  const save = () =>
    void (
      says &&
      run(async () => {
        // Someone picked may have left the group since: with one of those the server takes none.
        const viewers = other ? (only && only.filter((id) => g?.members.some((m) => m.id === id))) : undefined
        if (!c) {
          const id = await createChannel(sheet.group, { name: says, section, sessions: split(picked).sessions, ...(viewers && { viewers }) })
          doneWith(sheet)
          return id && navigate(groupPath(sheet.group, id))
        }
        const change = {
          ...(says !== was.name && { name: says }),
          ...(about.trim() !== was.about && { about: about.trim() }),
          ...(section !== was.section && { section: section ?? null }),
          ...(viewers !== undefined && { viewers }),
        }
        if (Object.keys(change).length) await changeChannel(c.id, change)
        doneWith(sheet)
      })
    )
  const form = (
    <div className="make">
      <Field first icon={<I of={ChannelMark} size={20} />} label={t("Channel name")} value={name} max={NAME} onText={setName} onEnter={save} />
      {c && <Field cls="is-about" label={t("About|channel")} place={t("What it's for")} value={about} max={ABOUT} onText={setAbout} onEnter={save} />}
      {sections.length > 0 && (
        <div className="make-row" role="radiogroup" aria-label={t("Section")} onKeyDown={onArrows}>
          <span>{t("Section")}</span>
          <div className="chips">
            {[{ id: undefined, name: t("At the top") }, ...sections].map((x) => (
              <B key={x.id ?? 0} cls="chip is-sec" role="radio" aria-checked={section === x.id} tabIndex={section === x.id ? 0 : -1} title={x.name} onClick={() => setSection(x.id)}>
                <span>{x.name}</span>
              </B>
            ))}
          </div>
        </div>
      )}
      {g && !c?.main && takesViewers(s, g.id) && (
        <div className="make-row is-one">
          <span>{t("Visible to")}</span>
          <div className="chips">
            <SeenChip g={g} viewers={viewers} disabled={busy} onClick={() => (clear(), turnTo(sheet, "page"))} />
          </div>
        </div>
      )}
      {!c && (
        <div className="make-row">
          <span>{t("Listeners")}</span>
          <Finder parts={choices(s, { only: "mine" })} picked={picked} onPick={(id) => setPicked(flip(picked, id))} place={t("Search your sessions")} none={t("None of your sessions is online. You can add them later.")} />
        </div>
      )}
      {after}
      {!asking && <Oops>{error}</Oops>}
      {c ? (
        <Swap k={asking ? "ask" : "keys"}>
          {asking ? (
            <Sure yes={t("Archive channel")} danger={false} busy={busy} onYes={() => void run(() => archive(s, c, dev)).then((ok) => ok && doneWith(sheet))} onNo={() => (clear(), setAsking(false))}>
              <p>{t("Archive # {name}? Nothing more can be said there. What was said stays, and it can be restored any time.", { name: was.name })}</p>
              <Oops>{error}</Oops>
            </Sure>
          ) : (
            <footer>
              {c.main ? (
                <small>
                  <I of={ChannelMark} size={15} />
                  <span>{t("Comes with the group, so it can't be archived")}</span>
                </small>
              ) : (
                <>
                  {!c.archived && (
                    <Key look="plain" disabled={busy} onClick={() => (clear(), setAsking(true))}>
                      <I of={Archive} size={16} />
                      {t("Archive channel")}
                    </Key>
                  )}
                  <i className="grow" />
                </>
              )}
              <Key look="send" busy={busy} disabled={!says} onClick={save}>
                {t("Save")}
              </Key>
            </footer>
          )}
        </Swap>
      ) : (
        <footer>
          <small>
            <I of={Bell} size={15} />
            <span>{!n ? t("Pick none and it's people only") : n === 1 ? t("1 of your sessions gets it. Others add their own.") : t("{n} of your sessions get it. Others add their own.", { n })}</span>
          </small>
          <Key look="send" busy={busy} disabled={!says} onClick={save}>
            {t("Add a channel")}
          </Key>
        </footer>
      )}
    </div>
  )
  return (
    <div className="steps" ref={box}>
      <Swap k={seen ? "seen" : "form"} how={sideOf("form", "seen")}>
        {!seen || !g ? (
          form
        ) : (
          <SeenPage s={s} g={g} viewers={viewers} picked={chosen ?? c?.viewers ?? []} onChange={(x) => (clear(), setOnly(x), x && setChosen(x))} done={alone ? t("Save") : t("Done")} busy={busy} onDone={() => (alone ? save() : turnTo(sheet))}>
            {after}
            {alone && <Oops>{error}</Oops>}
          </SeenPage>
        )}
      </Swap>
    </div>
  )
}

/** A new section, or with `id` another name for one that is there. */
export function SectionForm({ s, sheet }: SheetOf<"section">) {
  const { group, id } = sheet, was = dataOf(s.channels[group] ?? { status: "loading" })?.sections.find((x) => x.id === id)?.name ?? ""
  const [name, setName] = useState(was), [asking, setAsking] = useState(false), { error, busy, run, clear } = useTry(), says = name.trim()
  useDirty(name !== was)
  const go = (f: () => Promise<unknown>) => void run(f).then((ok) => ok && doneWith(sheet))
  const save = () => says && go(async () => (id === undefined ? createSection(group, says) : says !== was && renameSection(group, id, says)))
  return (
    <div className="make">
      <Field first icon={<I of={Folder} size={18} />} label={t("Section name")} place={t("Section name, like “2.4 release”")} value={name} max={NAME} onText={setName} onEnter={save} />
      {!asking && <Oops>{error}</Oops>}
      <Swap k={asking ? "ask" : "keys"}>
        {asking ? (
          <Sure yes={t("Remove section")} busy={busy} onYes={() => go(() => removeSection(group, id!))} onNo={() => (clear(), setAsking(false))}>
            <p>{t("Remove the section “{name}”? Its channels stay and move to the top.", { name: was })}</p>
            <Oops>{error}</Oops>
          </Sure>
        ) : (
          <footer>
            {id === undefined ? (
              <small>
                <I of={ChevronDown} size={15} />
                <span>{t("For when there are many channels. Everyone can fold it away.")}</span>
              </small>
            ) : (
              <>
                <Key look="plain" disabled={busy} onClick={() => (clear(), setAsking(true))}>
                  <I of={Trash2} size={16} />
                  {t("Remove section")}
                </Key>
                <i className="grow" />
              </>
            )}
            <Key look="send" busy={busy} disabled={!says} onClick={save}>
              {id === undefined ? t("Add a section") : t("Save")}
            </Key>
          </footer>
        )}
      </Swap>
    </div>
  )
}
