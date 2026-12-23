import { useRef, useState, type KeyboardEvent, type ReactNode } from "react"
import { ApiError } from "@/data/layer"
import { acceptRequest, dataOf, declineRequest, getState, PICTURE_TYPES } from "@/data/store"
import type { Request } from "@/data/contract"
import { t } from "@/i18n"
import { groupPath, groupSetPath, navigate } from "@/lib/router"
import { B, Key, onArrows, Oops, Spin, useTry, YesNo } from "@/ui/bits"
import { Avatar, Place } from "@/ui/faces"
import { attempt } from "@/ui/state"

// What the pages of people, of groups and of my own settings share.

/** Enter in a line of text, unless it ends a word being composed. */
export const onEnter = (run: (field: HTMLInputElement) => void) => (e: KeyboardEvent<HTMLInputElement>) => {
  if (e.key !== "Enter" || e.nativeEvent.isComposing) return
  e.preventDefault()
  run(e.currentTarget)
}

/** Runs it; a refusal that `says` has words for is thrown in those. */
export async function inWords<T>(run: () => Promise<T>, says: (e: ApiError) => string | undefined) {
  try {
    return await run()
  } catch (e) {
    const why = e instanceof ApiError && says(e)
    throw why ? new ApiError(e.status, "said", why, e.retryAfter) : e
  }
}

/** One of a few, each on a row of its own. */
export const Modes = <K extends string>({ label, value, options, pick }: { label: string; value?: K; options: [id: K, name: string, sub?: string][]; pick: (id: K) => void }) => (
  <div className="modes" role="radiogroup" aria-label={label} onKeyDown={onArrows}>
    {options.map(([id, name, sub], i) => (
      <B key={id} cls={`mode ${sub ? "" : "is-low"}`} role="radio" aria-checked={id === value} tabIndex={value === undefined ? (i ? -1 : 0) : id === value ? 0 : -1} onClick={() => pick(id)}>
        <i className="dot" />
        {sub ? (
          <span className="line-t">
            <b>{name}</b>
            <small>{sub}</small>
          </span>
        ) : (
          <b>{name}</b>
        )}
      </B>
    ))}
  </div>
)

/** A line that goes with a request, and the key that sends it. */
export const Note = ({ label, place, text, onText, go, busy, onGo }: { label: string; place: string; text: string; onText: (text: string) => void; go: string; busy: boolean; onGo: () => void }) => (
  <div className="hit-ask">
    <label className="well focus-ring is-field">
      <input placeholder={place} aria-label={label} value={text} maxLength={200} autoComplete="off" onChange={(e) => onText(e.target.value)} onKeyDown={onEnter(onGo)} />
    </label>
    <Key sm look="send" busy={busy} onClick={onGo}>
      {go}
    </Key>
  </div>
)

/** A big face at the top of a page, and the keys that change it. `tired`: what it says when it was changed too often. */
export function Picture({ face, change, has, tired, onPick, onDrop }: { face: ReactNode; change: string; has: boolean; tired: string; onPick: (picture: File) => Promise<unknown>; onDrop: () => Promise<unknown> }) {
  const { error, busy, run } = useTry(), picker = useRef<HTMLInputElement>(null)
  const go = (f: () => Promise<unknown>) => void run(() => inWords(f, (e) => (e.status === 429 ? tired : undefined)))
  return (
    <>
      <div className="g-top">
        {face}
        <input
          ref={picker}
          type="file"
          hidden
          accept={PICTURE_TYPES.join()}
          onChange={(e) => {
            const picture = e.target.files?.[0]
            e.target.value = ""
            if (picture) go(() => onPick(picture))
          }}
        />
        <Key look="plain" sm busy={busy} onClick={() => picker.current!.click()}>
          {change}
        </Key>
        {has && (
          <Key look="plain" sm disabled={busy} onClick={() => go(onDrop)}>
            {t("Remove")}
          </Key>
        )}
      </div>
      <Oops>{error}</Oops>
    </>
  )
}

/** A name written over: it is saved when the field is left, or by Enter. `wrong`: why it can't be one. */
export function NameField({ label, value, wrong, save }: { label: string; value: string; wrong: (name: string) => string | undefined; save: (name: string) => Promise<unknown> }) {
  const [text, setText] = useState(value), [was, setWas] = useState(value), [why, setWhy] = useState<string>()
  const { error, busy, run, clear } = useTry()
  if (was !== value) {
    setWas(value)
    setText(value)
  }
  const done = () => {
    const name = text.trim(), why = name === value ? undefined : wrong(name)
    setText(name)
    setWhy(why)
    if (!why && name !== value) void run(() => save(name))
  }
  return (
    <>
      <label className="field">
        <span>{label}</span>
        <span className="well focus-ring is-field">
          <input
            aria-label={label}
            value={text}
            readOnly={busy}
            autoComplete="off"
            enterKeyHint="done"
            onChange={(e) => {
              setText(e.target.value)
              setWhy(undefined)
              clear()
            }}
            onBlur={done}
            onKeyDown={onEnter((field) => field.blur())}
          />
          {busy && <Spin size={16} />}
        </span>
      </label>
      <p className="field-why" role="alert">
        {why ?? error}
      </p>
    </>
  )
}

/** Someone waits for my yes: to be a contact, to have me in a group, or to come into one I run. */
function Asks({ r }: { r: Request }) {
  const [busy, setBusy] = useState(false), { group, from } = r
  const name = r.kind === "group" ? (group?.name ?? from.name) : from.name, size = r.kind === "join" ? 36 : 40
  const go = async (run: () => Promise<unknown>) => {
    setBusy(true)
    await attempt(run)
    setBusy(false)
  }
  const yes = () =>
    go(async () => {
      const got = await acceptRequest(r)
      if (r.kind !== "group" || !got?.group) return
      navigate(groupPath(got.group.id))
      // None of mine hears anything there until I pick which.
      if (dataOf(getState().agents)?.length) navigate(groupSetPath(got.group.id, "sessions"))
    })
  return (
    <div className="ask notice" data-flip={`ask:${r.id}`}>
      <div className="ask-h">
        {r.kind === "group" ? <Place name={name} src={group?.avatar_url} size={size} /> : <Avatar name={name} src={from.avatar_url} size={size} />}
        <span>
          <span className="ask-n">
            <b title={name}>{name}</b>
            <small className="num">{r.kind === "group" ? group?.id : from.id}</small>
          </span>
          <small>{r.kind === "group" ? (r.member_count === undefined ? t("{name} invited you", { name: from.name }) : r.member_count === 1 ? t("{name} invited you · 1 person", { name: from.name }) : t("{name} invited you · {n} people", { name: from.name, n: r.member_count })) : r.kind === "contact" ? t("Wants to add you as a contact") : t("Wants to join")}</small>
        </span>
      </div>
      {r.note && <p>{r.note}</p>}
      <YesNo yes={r.kind === "group" ? t("Join") : r.kind === "contact" ? t("Accept") : t("Allow")} no={t("Decline")} busy={busy} onYes={() => void yes()} onNo={() => void go(() => declineRequest(r))} />
    </div>
  )
}
export const Requests = ({ all }: { all: Request[] }) => all.map((r) => <Asks key={r.id} r={r} />)
