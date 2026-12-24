import { useState, type KeyboardEvent, type ReactNode } from "react"
import { Archive, Bell, ChevronDown, Folder, Trash2 } from "lucide-react"
import type { Conversation } from "@/data/contract"
import { changeChannel, conversationOf, conversationTitle, createChannel, createSection, dataOf, groupOf, removeSection, renameSection } from "@/data/store"
import { t } from "@/i18n"
import { groupPath, navigate } from "@/lib/router"
import { B, Key, onArrows, Oops, Swap, useTry } from "@/ui/bits"
import { choices, Finder, flip, split, type Choices } from "@/ui/finder"
import { Sure, useDirty } from "@/ui/frame"
import { ChannelMark, I } from "@/ui/icons"
import type { SheetOf } from "@/ui/props"
import { doneWith } from "@/ui/state"
import { archive } from "./menu"

// Making a channel or a section, and changing one (prototype/parts/7-channels.js, 9-groups.js).

/** As the server counts them: characters. */
const NAME = 40
const ABOUT = 200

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
  const says = name.trim(), n = picked.length
  useDirty(name !== was.name || about !== was.about || n > 0)

  const save = () =>
    void (
      says &&
      run(async () => {
        if (!c) {
          const id = await createChannel(sheet.group, { name: says, section, sessions: split(picked).sessions })
          doneWith(sheet)
          return id && navigate(groupPath(sheet.group, id))
        }
        const change = {
          ...(says !== was.name && { name: says }),
          ...(about.trim() !== was.about && { about: about.trim() }),
          ...(section !== was.section && { section: section ?? null }),
        }
        if (Object.keys(change).length) await changeChannel(c.id, change)
        doneWith(sheet)
      })
    )
  // Those in the group already come first.
  const inGroup = new Set([...(inside?.sessions ?? []), ...(groupOf(s, sheet.group)?.my_sessions ?? [])].map((x) => `s:${x.id}`))
  const mine: Choices = c ? [] : choices(s, { only: ["mine"] }).map(([title, l]) => [title, l.toSorted((a, b) => Number(inGroup.has(b.id)) - Number(inGroup.has(a.id)))])
  return (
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
      {!c && (
        <div className="make-row">
          <span>{t("Listeners")}</span>
          <Finder groups={mine} picked={picked} onPick={(id) => setPicked(flip(picked, id))} place={t("Search your sessions")} none={t("None of your sessions is online. You can add them later.")} />
        </div>
      )}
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
          <Sure yes={t("Delete section")} busy={busy} onYes={() => go(() => removeSection(group, id!))} onNo={() => (clear(), setAsking(false))}>
            <p>{t("Delete “{name}”? Its channels stay and move to the top.", { name: was })}</p>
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
                  {t("Delete section")}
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
