import { useEffect, useMemo, useRef, useState } from "react"
import { CircleAlert, Copy, Download, Share } from "lucide-react"
import dark from "@/brand/logo/imbo-wordmark-dark.svg"
import light from "@/brand/logo/imbo-wordmark-light.svg"
import { fetchDrawn } from "@/chat/files"
import { pickedIn } from "@/chat/pick"
import { isHere, subjectOf, type Subject } from "@/chat/subject"
import type { Message } from "@/data/contract"
import { dataOf, type State } from "@/data/store"
import { t } from "@/i18n"
import { longDate, sameDay, shortDate } from "@/lib/format"
import { namesAt, onlyCode } from "@/lib/markdown"
import { Done, Key, Switch } from "@/ui/bits"
import { TalkFace, Tile } from "@/ui/faces"
import { Line } from "@/ui/frame"
import { ChannelMark, I } from "@/ui/icons"
import type { SheetOf } from "@/ui/props"
import { copy, doneWith, themeOf, unpick } from "@/ui/state"
import { Reel } from "./reel"

// Messages picked in a chat as one picture (prototype/parts/9-states.js): what is looked at is the picture itself, drawn
// in this browser and sent nowhere.

/** The most of a message that is in the picture. */
const LONG = 2000
/** What a canvas holds: iOS draws nothing over the first, and no browser anything longer than the second. */
const AREA = 16_777_216
const SIDE = 16_384
const LINGER = 900

/** A long message by its start, with how much isn't there; in one that is only code, as its last line. */
function short(body: string) {
  const all = Array.from(body)
  if (all.length <= LONG) return body
  const start = all.slice(0, LONG).join(""), n = all.length - LONG
  const rest = n === 1 ? t("1 more character not shown") : t("{n} more characters not shown", { n }), open = (start.match(/^\s*```/gm)?.length ?? 0) % 2
  return open && onlyCode(body) ? `${start}…\n\n${rest}\n\`\`\`` : `${start}…${open ? "\n```" : ""}\n\n*${rest}*`
}
/** Code, which keeps the @ it has. */
const CODE = /(```[\s\S]*?(?:```|$)|`[^`\n]+`)/
/** An @ and what's written on to it, as someone the messages don't say they name. */
const AT = /(^|[^\w.+-])@[^\s，。：、；！？,.:;!?()（）]+/g
/** Stands for someone while the rest is looked through: no message has it. */
const HELD = "\uE000"
/** Nobody's name or picture is in what this gives, but for what was written out in the words themselves. */
function hidden(s: State, list: Message[]): Message[] {
  const met = [...(dataOf(s.contacts) ?? []), ...(dataOf(s.groups) ?? []).flatMap((g) => g.members)].flatMap((x) => [x.name, ...x.sessions.map((y) => y.title)])
  const said = list.flatMap((m) => [m.from.name, m.from.agent?.title, m.to?.title, m.quote?.from_name, ...m.mentions.map((x) => x.name), ...(m.forward?.items.flatMap((x) => [x.name, x.session?.title]) ?? [])])
  const names = [...met, ...said, ...(dataOf(s.agents) ?? []).map((x) => x.title)].filter((x) => x !== undefined)
  const words = (text: string) => {
    for (const [from, to] of namesAt(text, names).reverse()) text = text.slice(0, from) + HELD + text.slice(to)
    return text.replace(AT, `$1${HELD}`).replaceAll(HELD, t("@someone"))
  }
  const veil = (text: string) => text.split(CODE).map((x, i) => (i % 2 ? x : words(x))).join("")
  return list.map((m) => ({
    ...m,
    from: { ...m.from, name: " ", agent: m.from.agent && { ...m.from.agent, title: t("A session") } },
    to: m.to && { ...m.to, title: "" },
    body: veil(m.body),
    mentions: [],
    quote: m.quote && { ...m.quote, from_name: m.quote.from_name && "……", preview: m.quote.preview && veil(m.quote.preview), text: m.quote.text && veil(m.quote.text) },
    forward: m.forward && { ...m.forward, source: { kind: "direct" }, items: m.forward.items.map((x) => ({ ...x, name: " ", session: undefined, mine: false, gone: false, body: x.gone ? "" : veil(x.body) })) },
  }))
}
const nobody = (s: State): State => ({ ...s, account: { ...s.account!, avatar_url: undefined }, contacts: { status: "ready", data: [] }, conversations: { status: "ready", data: [] }, groups: { status: "ready", data: [] } })

/** Three pixels to one, fewer when it would be more than a canvas holds. One that can't be read back isn't a picture. */
async function draw(card: HTMLElement) {
  const { domToBlob } = await import("modern-screenshot")
  await Promise.all([...card.querySelectorAll("img")].map((x) => x.decode().catch(() => undefined)))
  const { offsetWidth: width, offsetHeight: height } = card
  // The page's own <img> asked for a photo without its origin, and the answer the browser kept can't be read by a script: it is asked for again.
  const photos = { requestInit: { cache: "force-cache" as const }, bypassingCache: /\/v1\/avatars\// }
  const blob = await domToBlob(card, { width, height, scale: Math.min(3, Math.sqrt(AREA / (width * height)), SIDE / height), type: "image/png", maximumCanvasSize: SIDE, fetch: photos })
  await createImageBitmap(blob).then((b) => b.close())
  const now = new Date(), at = `${now.toLocaleDateString("sv")} ${now.toLocaleTimeString("sv").replaceAll(":", ".")}`
  return new File([blob], `Imbo ${at}.png`, { type: "image/png" })
}
const canShare = () => !!navigator.canShare?.({ files: [new File([""], "a.png", { type: "image/png" })] })
const canCopy = () => typeof ClipboardItem !== "undefined" && !!navigator.clipboard?.write

function Head({ s, sub, hide, list }: { s: State; sub: Subject; hide: boolean; list: Message[] }) {
  const { kind, c, x, name } = sub, [a, b] = [list[0].created_at, list.at(-1)!.created_at]
  return (
    <header>
      {kind === "g" ? (
        <span className="hash">
          <I of={ChannelMark} size={18} />
        </span>
      ) : (
        !hide && (c ? <TalkFace s={s} c={c} size={26} /> : x && <Tile of={x} tool={x.tool} size={26} />)
      )}
      <b>{hide && kind !== "g" ? t("A conversation") : name}</b>
      <small>{sameDay(a, b) ? shortDate(a) : t("{from} – {to}", { from: longDate(a), to: longDate(b) })}</small>
    </header>
  )
}

export function ImageForm({ s, u, dev, sheet }: SheetOf<"image">) {
  const { key, ids } = sheet, found = subjectOf(s, key), sub = isHere(found) ? found : undefined
  const [hide, setHide] = useState(false), [tries, setTries] = useState(0)
  const [file, setFile] = useState<File>(), [error, setError] = useState<string>(), [done, setDone] = useState<"save" | "copy" | "share">()
  const [ready, setReady] = useState(false), card = useRef<HTMLDivElement>(null), theme = themeOf(u)
  // The messages as they were picked: what happens to them while the sheet is open doesn't change the picture.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const list = useMemo(() => (sub ? pickedIn(s, key, ids, sub.c?.root === undefined ? undefined : s.roots[sub.c.root]) : []).map((m) => ({ ...m, body: short(m.body) })), [key, ids])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const shown = useMemo(() => (hide ? hidden(s, list) : list), [list, hide])
  // Its pictures are there before it is made; a frame later they are on it.
  useEffect(() => {
    let live = true
    void fetchDrawn(list.flatMap((m) => m.files)).then(() => requestAnimationFrame(() => requestAnimationFrame(() => live && setReady(true))))
    return () => void (live = false)
  }, [list])
  // It is made before it is asked for: a browser only lets it be shared or copied right after the press.
  useEffect(() => {
    if (!card.current || !ready) return
    let live = true
    setFile(undefined)
    setError(undefined)
    draw(card.current).then((f) => live && setFile(f), () => live && setError(t("The image couldn't be made. Pick fewer messages and try again.")))
    return () => void (live = false)
  }, [shown, theme, dev, tries, ready])
  if (!sub || !list.length) return null

  const end = (how: NonNullable<typeof done>) => {
    setDone(how)
    setTimeout(() => {
      doneWith(sheet)
      unpick()
    }, LINGER)
  }
  const save = () => {
    const url = URL.createObjectURL(file!)
    Object.assign(document.createElement("a"), { href: url, download: file!.name }).click()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
    end("save")
  }
  const put = async () => ((await copy("image", file!)) ? end("copy") : setError(t("Couldn't copy it")))
  const share = () => navigator.share({ files: [file!] }).then(() => end("share"), (e: Error) => e.name !== "AbortError" && setError(t("Couldn't share it. Save it, then send the file.")))
  const shares = dev === "p" && canShare(), busy = !file && !error
  return (
    <div className="make">
      <div className="shotbox">
        <div ref={card} className={`shotcard ${hide ? "is-anon" : ""}`}>
          <Head s={s} sub={sub} hide={hide} list={list} />
          <Reel s={hide ? nobody(s) : s} dev={dev} k={key} kind={sub.kind} list={shown} />
          <footer>
            <img className="is-l" src={light} alt="IMBO" />
            <img className="is-d" src={dark} alt="IMBO" />
          </footer>
        </div>
      </div>
      <Line low name={t("Hide names and pictures")}>
        <Switch on={hide} label={t("Hide names and pictures")} onClick={() => setHide(!hide)} />
      </Line>
      <footer>
        {error ? (
          <small className="oops" role="alert">
            <I of={CircleAlert} size={15} />
            <span>{error}</span>
          </small>
        ) : (
          <small>{t("Made in this browser, never uploaded.")}</small>
        )}
        {error && !file ? (
          <Key look="plain" onClick={() => setTries(tries + 1)}>
            {t("Try again")}
          </Key>
        ) : (
          <>
            <Key look="plain" busy={busy} onClick={save}>
              <Done on={done === "save"} icon={<I of={Download} size={16} />} text={t("Save to Downloads")} done={t("Saved")} />
            </Key>
            {shares ? (
              <Key look="send" busy={busy} onClick={() => void share()}>
                <I of={Share} size={16} />
                {t("Share…")}
              </Key>
            ) : (
              canCopy() && (
                <Key look="send" busy={busy} onClick={() => void put()}>
                  <Done on={done === "copy"} icon={<I of={Copy} size={16} />} text={t("Copy image")} done={t("Copied")} />
                </Key>
              )
            )}
          </>
        )}
      </footer>
    </div>
  )
}
