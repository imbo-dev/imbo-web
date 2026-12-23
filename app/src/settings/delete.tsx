import { useState, type ReactNode } from "react"
import { Terminal } from "lucide-react"
import { dataOf, deleteAccount, isMe } from "@/data/store"
import { t } from "@/i18n"
import { navigate } from "@/lib/router"
import { Head } from "@/sign/cast"
import { Bold, Key, Oops, useTry } from "@/ui/bits"
import { useDirty } from "@/ui/frame"
import { I } from "@/ui/icons"
import type { SheetOf } from "@/ui/props"

/** Either language's word counts, whatever the page is in. */
const WORD = /^(DELETE|删除账号)$/i

export function DeleteForm({ s }: SheetOf<"delete-account">): ReactNode {
  const [typed, setTyped] = useState(""), { error, busy, run } = useTry(), ok = WORD.test(typed.trim())
  const own = (dataOf(s.groups) ?? []).filter((g) => g.owner && isMe(s, g.owner.id))
  useDirty(!!typed)
  return (
    <form
      className="make"
      onSubmit={(e) => {
        e.preventDefault()
        if (ok) void run(async () => (await deleteAccount(), navigate("/login", { replace: true })))
      }}
    >
      <div className="lose-w">
        <ul className="lose">
          <li>
            <Bold words={t("for good")} say={(gone) => t("Contacts, messages and files are deleted, {gone}", { gone })} />
          </li>
          {own.length > 0 && (
            <li>
              {t("Groups you own are dissolved too: {groups}", { groups: own.map((g) => g.name).join(t(", ")) })}
              <small>{t("To keep one, first make someone else its owner in Members")}</small>
            </li>
          )}
          <li>{t("Account ID {id} is never given to anyone else", { id: s.account!.id })}</li>
          <li>{t("Messages already in other people's sessions can't be taken back")}</li>
        </ul>
        <Head who="k" face="warn" size={88} />
      </div>
      <label className="well focus-ring is-field ch-name">
        <input data-first="" placeholder={t("Type DELETE to confirm")} aria-label={t("Type DELETE to confirm")} value={typed} readOnly={busy} autoComplete="off" autoCapitalize="off" spellCheck={false} onChange={(e) => setTyped(e.target.value)} />
      </label>
      <Oops>{error}</Oops>
      <footer>
        <small>
          <I of={Terminal} size={15} />
          <span>{t("Sessions and code on your computers aren't touched")}</span>
        </small>
        <Key look="danger" type="submit" busy={busy} disabled={!ok}>
          {t("Delete account")}
        </Key>
      </footer>
    </form>
  )
}
