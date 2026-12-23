import { useEffect, useState, type ReactNode } from "react"
import { EyeOff, Search } from "lucide-react"
import type { Found } from "@/data/contract"
import { contactOf, contactTarget, findAccount, isMe, memberOf, requestContact } from "@/data/store"
import { t } from "@/i18n"
import { goUp, navigate, personPath, placeOf } from "@/lib/router"
import { B, Bones, CopyKey, Key, Swap, useTry } from "@/ui/bits"
import { Avatar } from "@/ui/faces"
import { useKept } from "@/ui/frame"
import { I } from "@/ui/icons"
import type { View } from "@/ui/props"
import { toast } from "@/ui/state"
import { askedFor, whyNotAsked } from "./ask"
import { inWords } from "./parts"

/** Whose account ID or email it is; undefined while it is asked, null when that couldn't be asked. */
function useFound(q: string | undefined) {
  const [got, setGot] = useState<{ q: string; found: Found | null }>()
  useEffect(() => {
    if (!q) return
    let on = true
    const id = setTimeout(() => {
      findAccount(q).then(
        (found) => on && setGot({ q, found }),
        () => on && setGot({ q, found: null }),
      )
    }, 400)
    return () => {
      on = false
      clearTimeout(id)
    }
  }, [q])
  return got && got.q === q ? got.found : undefined
}

/** Someone is asked by their account ID or email (prototype/parts/9-people.js); who that is shows before. */
export function AddContact({ s }: View): ReactNode {
  const [f, put, drop] = useKept("new-contact", { key: "", note: "" }), { error, busy, run, clear } = useTry()
  const me = s.account!, typed = f.key.trim(), to = contactTarget(typed), id = to && "account_id" in to ? to.account_id : undefined
  const self = id === undefined ? !!me.email && typed.toLowerCase() === me.email.toLowerCase() : isMe(s, id)
  const found = useFound(to && !self ? (id === undefined ? typed : String(id)) : undefined), whose = id ?? found?.account?.id
  const sent = s.sentRequests.find((r) => r.to.id === whose)?.to, known = whose === undefined || self ? undefined : (contactOf(s, whose) ?? memberOf(s, whose) ?? sent ?? found?.account), had = whose !== undefined && !!contactOf(s, whose)
  const looking = !!to && !self && !known && found === undefined, gone = t("No such account. Check it with them again."), none = error === gone || (!known && !!found)
  const ready = !!to && !self && !looking && !had && !sent && !none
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
  const why = self ? t("That's your own account.") : (error ?? (none ? gone : undefined))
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
      <Swap k={!to || self || none ? "own" : known ? String(known.id) : looking ? "look" : "found"}>
        {!to || self || none ? (
          <div className="own-id">
            <span>{t("Or give them yours")}</span>
            <b className="num">{me.id}</b>
            <CopyKey label={t("Copy my account ID")} text={String(me.id)} />
          </div>
        ) : looking ? (
          <div className="found">
            <Bones n={1} kind="list" />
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
