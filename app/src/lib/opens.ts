import { kindOf } from "./file-kind"

// What a link in a message opens, and whether it goes where it says. The same in the App and on the web.

/** Where a link someone wrote goes, as what opens it reads it: a web page, an email or a group's invite. Nothing else is a link. */
export function opens(href: string): URL | undefined {
  if (!/^(?:https?|mailto|imbo):/i.test(href)) return undefined
  try {
    const url = new URL(href)
    if (url.protocol === "imbo:") return inviteIn(url) ? url : undefined
    if (url.protocol === "mailto:") return url.pathname.includes("@") ? url : undefined
    return url.host ? url : undefined
  } catch {
    return undefined
  }
}
/** The code of the group's invite a link is, imbo://i/<code>. */
export const inviteIn = (url: URL) => /^imbo:\/\/i\/([\w-]+)\/?$/i.exec(url.href)?.[1]

const cut = (s: string, most: number) => ([...s].length > most ? `${[...s].slice(0, most).join("")}…` : s)
/** Its address as it is read: without what someone could put before the @, and with letters that only look like others written as xn--. */
const real = (url: URL) => (url.host && url.protocol !== "imbo:" ? url.host + url.pathname + url.search + url.hash : url.protocol === "mailto:" ? url.pathname : url.href).replace(/\/$/, "")
const plainly = (s: string) => {
  const bare = s.trim().replace(/^(?:https?:\/\/|mailto:)/i, "").replace(/^www\./i, "").replace(/\/$/, "")
  try {
    return decodeURI(bare).toLowerCase()
  } catch {
    return bare.toLowerCase()
  }
}

/** The whole address of a link whose words, `said`, are something else. */
export function address(said: string, url: URL): string | undefined {
  return plainly(said) === plainly(real(url)) ? undefined : cut(url.protocol === "mailto:" ? real(url) : url.protocol === "imbo:" ? url.href : `${url.protocol}//${real(url)}`, 300)
}

/** Between the words an address could be among. */
const BETWEEN = /[\s<>"'“”‘’「」『』《》【】（）()，。、；：！？,;]+/u
const HOST = /^(?:[\p{L}\p{N}_-]+\.)+(?:\p{L}{2,}|xn--[\w-]+)(?=$|[:/?#])/u
/** Endings of files that addresses have too, as docs.rs and bun.sh do. */
const BOTH = /\.(?:md|mov|py|rs|sh|zip)$/i
/**
 * Where a link really goes, for its words to be followed by, when they read as another address: `https://imbo.dev` that opens
 * evil.example. A shorter form of the same one is no other, and neither is the name of a file.
 */
export function elsewhere(said: string, url: URL): string | undefined {
  const goes = plainly(real(url))
  if (plainly(said) === goes) return undefined
  const other = said.split(BETWEEN).some((x) => {
    const word = x.replace(/[.…:!?]+$/, "")
    const it = plainly(word)
    const [host] = HOST.exec(word.replace(/^.*@/, "")) ?? []
    // A line of it may be named too, main.rs:42.
    const file = !!host && /^(?::\d+|#.*)?$/.test(word.slice(host.length)) && (BOTH.test(host) ? goes.includes(host.toLowerCase()) : !!kindOf(host))
    if (!it || !(/^[a-z][a-z\d+.-]*:\/\//i.test(word) || /^www\./i.test(word) || (host && !file))) return false
    return !(goes.startsWith(it) && (it.includes("/") || !goes[it.length] || "/?#:".includes(goes[it.length])))
  })
  return other ? cut(real(url), 60) : undefined
}
