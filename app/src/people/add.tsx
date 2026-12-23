import type { ReactNode } from "react"
import { EyeOff, Search } from "lucide-react"
import { contactOf, contactTarget, isMe, memberOf, requestContact } from "@/data/store"
import { t } from "@/i18n"
import { goUp, navigate, personPath, placeOf } from "@/lib/router"
import { B, CopyKey, Key, Swap, useTry } from "@/ui/bits"
import { Avatar } from "@/ui/faces"
import { useKept } from "@/ui/frame"
import { I } from "@/ui/icons"
import type { View } from "@/ui/props"
import { toast } from "@/ui/state"
import { askedFor, whyNotAsked } from "./ask"
import { inWords } from "./parts"

/** Someone is asked by their account ID or email (prototype/parts/9-people.js). Who that is shows once I know them from somewhere; else the server tells after it is sent. */
export function AddContact({ s }: View): ReactNode {
  const [f, put, drop] = useKept("new-contact", { key: "", note: "" }), { error, busy, run, clear } = useTry()
  const me = s.account!, typed = f.key.trim(), to = contactTarget(typed), id = to && "account_id" in to ? to.account_id : undefined
  const self = id === undefined ? !!me.email && typed.toLowerCase() === me.email.toLowerCase() : isMe(s, id)
  const sent = s.sentRequests.find((r) => r.to.id === id)?.to, known = id === undefined || self ? undefined : (contactOf(s, id) ?? memberOf(s, id) ?? sent), had = id !== undefined && !!contactOf(s, id)
  const none = error === t("No such account. Check it with them again."), ready = !!to && !self && !had && !sent && !none
  const go = () => {
    if (!ready) return
    void run(async () => {
      const r = await inWords(() => requestContact(to, f.note.trim() || undefined), (e) => whyNotAsked(e, typed, known?.name))
      if (!r) return
      drop()
      toast(askedFor(r), "success")
      if (placeOf(location.pathname)?.page !== "new-contact") return
      if ("contact" in r) navigate(personPath(r.contact.id), { replace: true })
      else goUp("/contacts")
    })
  }
  const why = self ? t("That's your own account.") : error
  return (
    <form
      className="make"
      onSubmit={(e) => {
        e.preventDefault()
        go()
      }}
    >
      <label className="well focus-ring is-field ch-name">
        <I of={Search} size={18} />
        <input
          placeholder={t("Their account ID or email")}
          aria-label={t("Account ID or email")}
          value={f.key}
          readOnly={busy}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          onChange={(e) => {
            clear()
            put({ key: e.target.value })
          }}
        />
      </label>
      {why && (
        <p className="mem-none is-in" role="alert">
          {why}
        </p>
      )}
      <Swap k={!to || self || none ? "own" : known ? String(id) : "found"}>
        {!to || self || none ? (
          <div className="own-id">
            <span>{t("Or give them yours")}</span>
            <b className="num">{me.id}</b>
            <CopyKey label={t("Copy my account ID")} text={String(me.id)} />
          </div>
        ) : (
          <div className="found">
            {known && (
              <B cls="line" onClick={() => navigate(personPath(known.id))}>
                <Avatar name={known.name} src={known.avatar_url} size={44} />
                <span className="line-t">
                  <b title={known.name}>{known.name}</b>
                  <small className="num">{known.id}</small>
                </span>
                {had ? <small>{t("Already a contact")}</small> : sent && <small>{t("Waiting for them to accept")}</small>}
              </B>
            )}
            {ready && (
              <label className="well focus-ring is-field">
                <input placeholder={t("Say who you are (optional)")} aria-label={t("Add a note")} value={f.note} readOnly={busy} maxLength={200} autoComplete="off" onChange={(e) => put({ note: e.target.value })} />
              </label>
            )}
          </div>
        )}
      </Swap>
      <footer>
        <small>
          <I of={EyeOff} size={15} />
          <span>{t("They can't see any of your sessions until you pick some")}</span>
        </small>
        <Key look="send" type="submit" busy={busy} disabled={!ready}>
          {t("Send the request")}
        </Key>
      </footer>
    </form>
  )
}
