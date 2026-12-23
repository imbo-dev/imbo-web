import { useState, type ReactNode } from "react"
import { ArrowUpRight, Mail, Server, Smartphone, SquareTerminal } from "lucide-react"
import type { Device } from "@/data/contract"
import { ApiError } from "@/data/layer"
import { dataOf, mailDownloadLink, nowOf, retry, setAtOnce, signOutComputer, type State } from "@/data/store"
import { t } from "@/i18n"
import { shortWhen, toolName } from "@/lib/format"
import { useSecondsUntil } from "@/lib/useSecondsUntil"
import { Step } from "@/programs/parts"
import { COMMAND, Lines, SITE } from "@/sign/parts"
import { Bones, CopyKey, Failed, Key, Oops, Slot, useTry } from "@/ui/bits"
import { Line, Sure } from "@/ui/frame"
import { computerIcon, I } from "@/ui/icons"
import type { View } from "@/ui/props"
import { toast } from "@/ui/state"

// The computers signed in to my account (prototype/parts/9-settings.js). What a computer allows is set at that computer.

const SYSTEMS: Record<string, string> = { macos: "macOS", linux: "Linux", windows: "Windows" }

function Computer({ s, d }: { s: State; d: Device }) {
  const [asking, setAsking] = useState(false), { error, busy, run } = useTry()
  const on = d.online ?? true, system = SYSTEMS[d.platform.split("-")[0]] ?? d.platform
  const open = (dataOf(s.agents) ?? []).filter((a) => a.device_id === d.id && a.online), m = open.filter((a) => nowOf(s, a) === "busy").length
  const once = s.programs.map((p) => p.computer).find((c) => c?.id === d.id)?.at_once, tools = d.tools?.filter((x) => x.connected).map((x) => toolName(x.tool))
  const how = on ? `${d.os ?? system} · ${m ? (open.length === 1 ? t("1 session, {m} busy", { m }) : t("{n} sessions, {m} busy", { n: open.length, m })) : open.length === 1 ? t("1 session open") : t("{n} sessions open", { n: open.length })}` : d.last_seen_at ? t("Not connected, last online {at}", { at: shortWhen(d.last_seen_at) }) : t("Offline")
  const remove = () =>
    run(async () => {
      if (await signOutComputer(d.id)) toast(t("{name} signed out", { name: d.name }), "success")
    })
  return (
    <section className="comp-c" data-flip={d.id}>
      <Line icon={<I of={computerIcon(d)} size={18} />} name={<span title={d.name}>{d.name}</span>} sub={how}>
        <Key look="plain" sm aria-expanded={asking} onClick={() => setAsking(!asking)}>
          {t("Remove")}
        </Key>
      </Line>
      <Slot on={asking}>
        <Sure yes={t("Remove")} busy={busy} onYes={() => void remove()} onNo={() => setAsking(false)}>
          <p>{t("Sessions on {name} stop sending and receiving right away. To use Imbo there again, run imbo login on it.", { name: d.name })}</p>
          <Oops>{error}</Oops>
        </Sure>
      </Slot>
      <div className="sub-l">
        {on && <Line low name={t("Allow new sessions from your phone")} sub={d.spawn ? t("On. Change it at that computer.") : t("Off. Change it at that computer.")} />}
        {tools && <Line low name={t("Connected coding tools")} sub={tools.join(t(", ")) || t("None|yet")} />}
        {once !== undefined && (
          <Line low name={t("Jobs from programs at once")}>
            <Step n={once} max={10} less={t("One less")} more={t("One more")} save={(n) => setAtOnce(d.id, n)} />
          </Line>
        )}
      </div>
    </section>
  )
}

/** The link to download Imbo goes to my own address, once a minute at most. */
function MailLink({ mail }: { mail: string }) {
  const { error, busy, run } = useTry(), [next, setNext] = useState(0), wait = useSecondsUntil(next)
  const go = () =>
    run(async () => {
      try {
        await mailDownloadLink()
        setNext(Date.now() + 60_000)
        toast(t("The link went to {mail}", { mail }), "success")
      } catch (e) {
        if (e instanceof ApiError && e.retryAfter) setNext(Date.now() + e.retryAfter * 1000)
        throw e
      }
    })
  return (
    <>
      <Line icon={<I of={Mail} size={18} />} name={t("Send yourself the download link")} sub={mail}>
        <Key look="plain" sm busy={busy} disabled={wait > 0} onClick={() => void go()}>
          {wait > 0 ? t("Again in {n} s", { n: wait }) : t("Email it to me")}
        </Key>
      </Line>
      <Oops>{error}</Oops>
    </>
  )
}

export function Computers({ s, dev }: View): ReactNode {
  const l = s.devices, first = l.status === "ready" && !l.data.length
  return (
    <div className="set-c">
      {l.status === "loading" ? <Bones n={3} kind="list" /> : l.status === "error" ? <Failed why={l.error.message} again={() => retry("devices")} /> : l.data.map((d) => <Computer key={d.id} s={s} d={d} />)}
      {dev === "d" && (
        <section className="comp-c" data-flip="app">
          <a className="line state-layer focus-ring" href={SITE} target="_blank" rel="noreferrer">
            <span className="act-i">
              <I of={Smartphone} size={18} />
            </span>
            <span className="line-t">
              <b>{t("Get the phone app")}</b>
              <small>{t("Open {site} on your phone to download it", { site: "imbo.dev" })}</small>
            </span>
            <I of={ArrowUpRight} size={16} />
          </a>
        </section>
      )}
      <h4 data-flip="h-more">{first ? t("Connect your computer") : t("Connect another computer")}</h4>
      <p className="mem-none" data-flip="more">
        {first ? <Lines>{t("Your sessions run on your computer.\nConnect it and use them from anywhere.")}</Lines> : t("Install Imbo on another computer, sign in with the same account, and it shows up here.")}
      </p>
      {s.account?.email && <MailLink mail={s.account.email} />}
      <Line icon={<I of={Server} size={18} />} name={t("Install on a server")} sub={t("On the server, run this line, then enter your email and the code.").replace("\n", "")} />
      <div className="pr-new">
        <div className="well is-field pr-cmd">
          <I of={SquareTerminal} size={17} />
          <code>{COMMAND}</code>
          <CopyKey label={t("Copy command")} text={COMMAND} />
        </div>
      </div>
    </div>
  )
}
