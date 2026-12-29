import { useState, type ReactNode } from "react"
import { Terminal } from "lucide-react"
import { dataOf, deleteAccount, isMe } from "@/data/store"
import { t } from "@/i18n"
import { navigate } from "@/lib/router"
import { Head } from "@/sign/cast"
import { Bold, Key, Oops, Retype, TypeWord, useTry } from "@/ui/bits"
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
            <Bold words={t("for good")} say={(gone) => t("Contacts, messages and files deleted {gone}", { gone })} />
          </li>
          {own.length > 0 && (
            <li>
              {t("Dissolve your groups: {groups}", { groups: own.map((g) => g.name).join(t(", ")) })}
              <small>{t("Transfer groups to keep them")}</small>
            </li>
          )}
          <li>{t("ID {id} retired", { id: s.account!.id })}</li>
          <li>{t("Delivered messages can’t be recalled")}</li>
        </ul>
        <Head who="k" face="warn" size={88} />
      </div>
      <Retype data-first="" value={typed} readOnly={busy} onChange={(e) => setTyped(e.target.value)}>
        <TypeWord />
      </Retype>
      <Oops>{error}</Oops>
      <footer>
        <small>
          <I of={Terminal} size={15} />
          <span>{t("Local sessions and code stay")}</span>
        </small>
        <Key look="danger" type="submit" busy={busy} disabled={!ok}>
          {t("Delete account")}
        </Key>
      </footer>
    </form>
  )
}
