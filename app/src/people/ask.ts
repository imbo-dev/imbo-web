import type { AccountRef } from "@/data/contract"
import type { ApiError } from "@/data/layer"
import { t } from "@/i18n"

/** Why a request to be a contact didn't go out. `name`: whose it is, when that is known. */
export function whyNotAsked(e: ApiError, typed: string, name?: string) {
  switch (e.type) {
    case "/errors/account-not-found":
      return t("No such account. Check it with them again.")
    case "/errors/invalid-email":
      return t("That isn't an 8-digit account ID or an email address.")
    case "/errors/cannot-add-self":
      return t("That's your own account.")
    case "/errors/rate-limited":
      return t("You've sent 20 requests today. Try again tomorrow.")
    case "/errors/already-contacts":
      return t("{name} is already one of your contacts.", { name: name ?? typed })
    case "/errors/request-pending":
      return t("You already asked {name}. They haven't answered yet.", { name: name ?? typed })
    case "/errors/unblock-first":
      return t("You blocked {name}. Unblock them on their profile first.", { name: name ?? typed })
    case "/errors/blocked":
      return t("{name} doesn't accept your requests.", { name: name ?? typed })
    case "/errors/recipient-inactive":
      return t("{name}'s account is inactive, so they can't get requests.", { name: name ?? typed })
  }
  return undefined
}
/** What came of it: it is out, or they had asked first and we are contacts now. */
export const askedFor = (r: { sent: AccountRef } | { contact: AccountRef }) => ("sent" in r ? t("Request sent to {name}", { name: r.sent.name }) : t("{name} had asked you too. You're contacts now.", { name: r.contact.name }))
