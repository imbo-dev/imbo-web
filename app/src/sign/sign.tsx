import { useEffect, useState } from "react"
import { isOver, messageOf } from "@/data/layer"
import type { LinkPreview } from "@/data/contract"
import { link, welcomed } from "@/data/store"
import { t } from "@/i18n"
import { groupPath, navigate } from "@/lib/router"
import type { View } from "@/ui/props"
import { bye } from "./bye"
import { useFlow } from "./flow"
import { Phone } from "./phone"
import { Wide } from "./wide"

/** An invite link that is open: being looked up, who it is from, no longer good, or not reached. */
export type Invited = { code: string } & ({ state: "wait" } | { state: "here"; link: LinkPreview; about: string } | { state: "over" } | { state: "lost"; why: string; again: () => void })

/** What a group's invite link says. One I'm in already opens the group. */
function useInvite(code: string | undefined, signedIn: boolean): Invited | undefined {
  const [got, setGot] = useState<{ code: string; link?: LinkPreview; why?: string }>()
  const [n, again] = useState(0)
  useEffect(() => {
    if (!code) return
    let on = true
    link(code).then(
      (l) => on && (l.member ? navigate(groupPath(l.group.id), { replace: true }) : setGot({ code, link: l })),
      (e: unknown) => on && setGot({ code, why: isOver(e) ? undefined : messageOf(e) }),
    )
    return () => void (on = false)
  }, [code, signedIn, n])
  if (!code) return undefined
  if (got?.code !== code) return { code, state: "wait" }
  if (!got.link) return got.why ? { code, state: "lost", why: got.why, again: () => (setGot(undefined), again((n) => n + 1)) } : { code, state: "over" }
  const { member_count: people, sessions_online: on } = got.link, who = people === 1 ? t("1 person") : t("{n} people", { n: people })
  return { code, state: "here", link: got.link, about: on === undefined ? who : `${who} · ${on === 1 ? t("1 session online") : t("{n} sessions online", { n: on })}` }
}

/** An invite and what an assistant asks were opened for themselves: signing in is on the way, and a computer can wait. */
const ERRANDS = /^\/(i|allow|connect)\//
/** Before the App: signing in, the first steps of a new account, and an invite link. `next`: where to go after; `code`: of the link. */
export function Sign({ s, dev, next, code }: View & { next: string; code?: string }) {
  const me = s.account ?? undefined, v = useInvite(code, !!me)
  // From one of those the first page of a phone is passed over, and the steps of a new account are.
  const errand = ERRANDS.test(next), f = useFlow(dev === "p" && !code && !errand ? "hi" : "mail"), fresh = s.isNew && !code
  useEffect(() => {
    if (fresh && errand) welcomed()
  }, [fresh, errand])
  // Just signed out: they wave, until something is typed.
  const [waves, setWaves] = useState(bye.on), typed = !!f.mail
  useEffect(() => {
    bye.on = false
    const id = setTimeout(() => setWaves(false), typed ? 0 : 2600)
    return () => clearTimeout(id)
  }, [typed])
  const of = { f, v, me, isNew: fresh, bye: waves, done: welcomed }
  return dev === "p" ? <Phone {...of} /> : <Wide {...of} />
}
