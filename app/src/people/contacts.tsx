import { useState, type ReactNode } from "react"
import { Search } from "lucide-react"
import type { Contact } from "@/data/contract"
import { callsOf, dataOf, isBlocked } from "@/data/store"
import { t } from "@/i18n"
import { navigate, personPath } from "@/lib/router"
import { Row } from "@/shell/lists"
import { Key } from "@/ui/bits"
import { Avatar } from "@/ui/faces"
import { I } from "@/ui/icons"
import type { View } from "@/ui/props"
import { Requests } from "./parts"

/** More contacts than this and there is a box to look one up in. */
const MANY = 12

function howIs(c: Contact, blocked: boolean) {
  if (blocked) return t("Blocked")
  if (!c.active) return t("Inactive")
  const n = c.sessions.filter((x) => x.online).length
  return n === 1 ? t("1 session online") : n ? t("{n} sessions online", { n }) : t("No sessions online")
}

/** Who asks to be a contact, whom I asked, and my contacts. `at`: the one open beside them. */
export function ContactRows({ s, dev, at }: View & { at?: number }): ReactNode {
  const [q, setQ] = useState(""), v = q.trim().toLowerCase(), size = dev === "p" ? 48 : 40
  const calls = callsOf(s), all = dataOf(s.contacts) ?? [], hit = all.filter((c) => !v || c.name.toLowerCase().includes(v) || String(c.id).includes(v))
  const go = (id: number) => () => navigate(personPath(id))
  return (
    <div className="rows">
      {all.length > MANY && (
        <label className="well focus-ring is-field mem-q">
          <I of={Search} size={16} />
          <input placeholder={t("Search contacts")} aria-label={t("Search contacts")} value={q} autoComplete="off" spellCheck={false} onChange={(e) => setQ(e.target.value)} />
        </label>
      )}
      {!v && <Requests all={calls} />}
      {!v && s.sentRequests.map((r) => <Row key={`w:${r.id}`} id={`w:${r.id}`} cls="is-wait" on={at === r.to.id} face={<Avatar name={r.to.name} src={r.to.avatar_url} size={size} />} title={r.to.name} prev={t("Waiting for them to accept")} onClick={go(r.to.id)} />)}
      {hit.map((c) => (
        <Row key={c.id} id={`p:${c.id}`} on={at === c.id} face={<Avatar name={c.name} src={c.avatar_url} size={size} online={c.sessions.some((x) => x.online)} />} title={c.name} prev={howIs(c, isBlocked(s, c.id))} onClick={go(c.id)} />
      ))}
      {!!v && !hit.length && <p className="mem-none">{t("Nothing named “{word}”.", { word: q.trim() })}</p>}
      {!all.length && !calls.length && !s.sentRequests.length && (
        <div className="mem-none is-failed">
          <p>{t("No contacts yet. Add one, and your sessions can talk to each other.")}</p>
          <Key look="plain" sm onClick={() => navigate("/contacts/new")}>
            {t("Add a contact")}
          </Key>
        </div>
      )}
    </div>
  )
}
