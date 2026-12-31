import { useState, type ReactNode } from "react"
import { MessagesSquare, Plus, Terminal } from "lucide-react"
import { homeOf, type Home } from "@/assistants/homes"
import names from "@/brand/avatars/names.json"
import type { Conversation, Helper, Someone } from "@/data/contract"
import { conversationTitle, isMe, photoOf, type State } from "@/data/store"
import { charsOf } from "@/lib/chars"
import { toolName } from "@/lib/format"
import { visible } from "@/lib/visible"
import { ChannelMark, I } from "./icons"

// Faces: a session's is square, one of 160 drawings with its tool's logo in the corner and a blue bubble while it's busy;
// a person's is round; a group's a square with its picture or two letters; a channel's is a #.

const drawings = import.meta.glob<string>("../brand/avatars/*.svg", { query: "?url", import: "default", eager: true })
const logos = import.meta.glob<string>("../brand/tools/*.svg", { query: "?url", import: "default", eager: true })
const logo = (name: string) => logos[`../brand/tools/${name}.svg`]
const TOOLS: Record<string, string> = {
  "claude-code": "claudecode-color",
  codex: "openai",
  cursor: "cursor",
  opencode: "opencode",
  antigravity: "antigravity-color",
  "minimax-code": "minimax-color",
  zcode: "zai",
  "kimi-code": "kimi-color",
  pi: "pi",
  hermes: "hermesagent",
  "deepseek-harness": "deepseek-color",
  "oh-my-pi": "ohmypi-color",
  "qwen-code": "qwen-color",
  "copilot-cli": "githubcopilot",
  "command-code": "commandcode",
  codewhale: "codewhale-color",
  grok: "grok",
  codebuddy: "codebuddy-color",
  cline: "cline",
}
/** A picture, or `or` where there is none or it can't be had, as without a connection. */
function Pic({ src, or }: { src?: string; or?: ReactNode }) {
  const [lost, setLost] = useState<string>()
  return src && src !== lost ? <img src={src} alt="" onError={() => setLost(src)} /> : or
}

/** A tool's logo; none for one this version doesn't know, which shows a terminal. */
export const toolLogo = (tool: string): string | undefined => (TOOLS[tool] ? logo(TOOLS[tool]) : undefined)
export const ToolLogo = ({ tool }: { tool: string }) => <Pic src={toolLogo(tool)} or={<I of={Terminal} size={16} />} />

export const AVATARS = Object.keys(names)
const INK = names as unknown as Record<string, [light: string, dark: string]>
/** The avatar a session of a server before 2.0 gets here: always the same one. */
const fallback = (id: string) => AVATARS[[...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % AVATARS.length]
type Drawn = { id?: string; session?: string; short_id?: string; avatar?: string }
export const avatarOf = (x: Drawn) => (x.avatar && INK[x.avatar] ? x.avatar : fallback(x.id ?? x.session ?? x.short_id ?? ""))
export const avatarUrl = (avatar: string) => drawings[`../brand/avatars/${avatar}.svg`]
/** A session's name has the color of its avatar. */
export const inkOf = (x: Drawn) => {
  const [light, dark] = INK[avatarOf(x)]
  return { "--nm": light, "--nm-d": dark } as React.CSSProperties
}

const Dots = () => (
  <>
    <i />
    <i />
    <i />
  </>
)
const size$ = (size: number, more?: React.CSSProperties) => ({ "--size": `${size}px`, ...more }) as React.CSSProperties

/** An assistant's own logo, as it is: the same in the dark, nothing recoloured, stretched or covered. */
export const Mark = ({ home }: { home: Home }) => (
  <i className={`mark is-${home.path}`}>
    <img src={home.mark} alt={home.mate} />
  </i>
)
/** One that isn't connected: whose it is, or a plus before one is picked. */
export const HomeMark = ({ home }: { home?: Home }) =>
  home ? (
    <span className="tie-i tile is-mate">
      <Mark home={home} />
    </span>
  ) : (
    <span className="tie-i is-add">
      <I of={Plus} size={18} />
    </span>
  )
/** An assistant: its logo on a tile, or the picture I gave it with the logo in the corner. `out`: it is no longer connected. */
const HelperFace = ({ home, avatar, size = 40, out, cls = "" }: { home: Home; avatar?: string; size?: number; out?: boolean; cls?: string }) => {
  const face = avatar && INK[avatar] ? avatarUrl(avatar) : undefined
  return (
    <span className={`tile is-mate ${face ? "is-face" : ""} ${out ? "is-out" : ""} ${cls}`} style={size$(size)}>
      {face ? (
        <>
          <img src={face} alt="" />
          <span className="by">
            <Mark home={home} />
          </span>
        </>
      ) : (
        <Mark home={home} />
      )}
    </span>
  )
}

/** One of mine, faded once it is gone. */
export const MateFace = ({ of, size }: { of: Helper; size?: number }) => <HelperFace home={homeOf(of.tool)!} avatar={of.avatar} size={size} out={!of.assistant.ready} />

/** `off`: not online. `bare`: without the tool's logo. */
export function Tile({ of, tool, size = 40, busy, off, bare }: { of: Drawn; tool?: string; size?: number; busy?: boolean; off?: boolean; bare?: boolean }) {
  const home = tool && homeOf(tool)
  if (home) return <HelperFace home={home} avatar={of.avatar} size={size} />
  return (
    <span className={`tile is-face ${off ? "is-off" : ""}`} style={size$(size, inkOf(of))}>
      <Pic src={avatarUrl(avatarOf(of))} />
      {tool && size >= 24 && !bare && (
        <span className="by" title={toolName(tool)}>
          <ToolLogo tool={tool} />
        </span>
      )}
      {busy && size >= 28 && (
        <span className={`busy ${size < 38 ? "is-s" : ""}`}>
          <Dots />
        </span>
      )}
    </span>
  )
}
/** A tool itself: only its logo. */
export const ToolTile = ({ tool, size = 40, off }: { tool: string; size?: number; off?: boolean }) => (
  <span className={`tile ${off ? "is-off" : ""}`} style={size$(size)}>
    <ToolLogo tool={tool} />
  </span>
)
/** A session's name in its color. */
export const Name = ({ of, children }: { of: Drawn; children: string }) => (
  <b className="ses-n" style={inkOf(of)}>
    {children}
  </b>
)

const initial = (name: string) => charsOf(visible(name).trim())[0]?.toUpperCase()
export function Avatar({ name, src, size = 40, online }: { name: string; src?: string; size?: number; online?: boolean }) {
  const face = (
    <span className="avatar" style={size$(size, { fontSize: Math.round(size * 0.4) })}>
      <Pic src={src} or={initial(name)} />
    </span>
  )
  return online === undefined ? (
    face
  ) : (
    <span className="with-dot">
      {face}
      {online && <i className="online" />}
    </span>
  )
}
export const Person = ({ s, id, name, size, online }: { s: State; id: number; name: string; size?: number; online?: boolean }) => <Avatar name={name} src={photoOf(s, id)} size={size} online={online} />

const HUES = ["#A25751", "#24749E", "#4D783C", "#7F6385", "#9B5D32"]
/** A program that hands out work: its picture, or its first letter on a color of its own, by the end of its ID as in the App. */
export const AppTile = ({ id, name, src, size = 40, off }: { id: string; name: string; src?: string; size?: number; off?: boolean }) => (
  <span className={`tile is-app ${off ? "is-off" : ""}`} style={size$(size, { background: src ? undefined : HUES[(parseInt(id.slice(-8), 16) || 0) % HUES.length], fontSize: Math.round(size * 0.46) })}>
    <Pic src={src} or={initial(name)} />
  </span>
)

/** Two letters stand for a group without a picture. */
const letters = (name: string) => charsOf(visible(name).trim()).slice(0, 2).join("")
export const Place = ({ name, src, size = 44 }: { name: string; src?: string; size?: number }) => (
  <span className={`place ${src ? "" : "is-word"}`} style={size$(size)}>
    <Pic src={src} or={letters(name)} />
  </span>
)

/** A person, a session or a program, as a message or a topic names them. */
export function Member({ s, of, size = 28, busy, tool }: { s: State; of: Someone & { tool?: string; program?: string }; size?: number; busy?: boolean; tool?: string }) {
  if (of.program) return <AppTile id={of.program} name={of.name} src={of.avatar_url} size={size} />
  if (of.session) return <Tile of={{ id: of.session, avatar: of.avatar }} tool={tool ?? of.tool} size={size} busy={busy} />
  return <Avatar name={of.name} src={of.avatar_url ?? (of.account === undefined ? undefined : photoOf(s, of.account))} size={size} />
}

/** A conversation's face: whose it is, the sessions in a huddle, or a #. */
export function TalkFace({ s, c, size = 40 }: { s: State; c: Conversation; size?: number }) {
  if (c.kind === "channel")
    return (
      <span className="ch-face" style={size$(size)}>
        <I of={ChannelMark} size={18} />
      </span>
    )
  if (c.kind === "direct" && c.peer) {
    const online = !isMe(s, c.peer.id) && s.contacts.status === "ready" ? s.contacts.data.find((p) => p.id === c.peer!.id)?.sessions.some((x) => x.online) : undefined
    return <Avatar name={c.peer.name} src={c.peer.avatar_url} size={size} online={online ?? false} />
  }
  const held = c.sessions ?? []
  if (!held.length)
    return c.kind === "direct" ? (
      <Avatar name={conversationTitle(c)} size={size} />
    ) : (
      <span className="ch-face" style={size$(size)}>
        <I of={MessagesSquare} size={18} />
      </span>
    )
  return (
    <span className="tile is-group" style={size$(size)}>
      {held.slice(0, 4).map((x) => (
        <Pic key={x.id} src={avatarUrl(avatarOf(x))} />
      ))}
    </span>
  )
}
