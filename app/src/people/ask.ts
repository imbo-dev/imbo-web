import type { AccountRef } from "@/data/contract"
import type { ApiError } from "@/data/layer"
import { t } from "@/i18n"

/** Why a request to be a contact didn't go out. `name`: whose it is, when that is known. */
export function whyNotAsked(e: ApiError, typed: string, name?: string) {
  switch (e.type) {
    case "/errors/account-not-found":
      return t("Check account")
    case "/errors/invalid-email":
      return t("8-digit ID or email")
    case "/errors/cannot-add-self":
      return t("Your own account")
    case "/errors/rate-limited":
      return t("20 requests. Retry tomorrow.")
    case "/errors/already-contacts":
      return t("{name} is already a contact", { name: name ?? typed })
    case "/errors/request-pending":
      return t("Awaiting {name}’s response", { name: name ?? typed })
    case "/errors/unblock-first":
      return t("Unblock {name} in profile", { name: name ?? typed })
    case "/errors/blocked":
      return t("{name} doesn't accept your requests.", { name: name ?? typed })
    case "/errors/recipient-inactive":
      return t("{name}’s account is inactive", { name: name ?? typed })
  }
  return undefined
}
/** What came of it: it is out, or they had asked first and we are contacts now. */
export const askedFor = (r: { sent: AccountRef } | { contact: AccountRef }) => ("sent" in r ? t("Request sent to {name}", { name: r.sent.name }) : t("Mutual request. {name} added.", { name: r.contact.name }))
