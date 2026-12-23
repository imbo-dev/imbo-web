import { links } from "../config/links";
import { door as copy } from "../copy/door";
import { hug } from "../lib/hug";
import heads, { type Mood } from "./heads";

/** 接口回的那几样，字段和 docs/DESIGN.md 的 LinkPreview 一致；member 只有在网页上登录过、又已经在群里才有 */
interface Preview { group: { name: string; avatar_url?: string }; member_count: number; sessions_online: number; by: { name: string; avatar_url?: string }; expires_at: string; note?: string; member?: boolean }
type State = "loading" | "ok" | "member" | "expired" | "revoked" | "missing" | "offline" | "busy" | "scan" | "pc";
const MOOD: Record<State, Mood> = { loading: "wait", ok: "look", member: "look", expired: "sorry", revoked: "sorry", missing: "lost", offline: "cut", busy: "wait", scan: "look", pc: "look" };

const root = document.querySelector<HTMLElement>("[data-door]")!, page = document.documentElement, invite = root.dataset.door === "invite";
const all = <T extends HTMLElement = HTMLElement>(q: string) => [...root.querySelectorAll<T>(q)], one = (q: string) => root.querySelector<HTMLElement>(q)!;
const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1), android = /Android/i.test(ua), phone = ios || android;
/** 聊天软件自带的浏览器：打不开别的 App，也下载不了安装包 */
const inside = phone && /MicroMessenger|\bQQ\/|Weibo|DingTalk|Lark|Feishu|AlipayClient|aweme|xhsdiscover/i.test(ua);
const code = invite ? location.pathname.match(/^\/i\/([A-Za-z0-9]{6,64})\/?$/)?.[1] : undefined;
// 登录码不留在地址栏和历史里
if (!invite && location.pathname !== "/q") history.replaceState(null, "", "/q");
const here = invite ? `https://imbo.dev/i/${code}` : "https://imbo.dev/q", app = invite ? `imbo://i/${code}` : "imbo://q";

let state: State = "loading", went = sessionStorage.getItem("went") === "1", shut = false, title: readonly [string, string] = invite ? copy.tab : copy.scanTab;
const lang = () => (page.lang === "en" ? 0 : 1);
const mood = heads(one("[data-stage]"));

function show(next: State = state): void {
  const was = document.activeElement, fresh = next !== state; state = next;
  const now = new Set([state, phone ? "phone" : "desk", ios ? "ios" : android ? "android" : /Mac/.test(ua) ? "mac" : "other", inside ? "inside" : "browser", went ? "went" : "fresh", shut ? "shut" : "open", one("[data-note]")?.textContent ? "note" : "bare"]);
  for (const e of all("[data-when]")) e.hidden = !e.dataset.when!.split(" ").every((r) => r.split("|").some((w) => now.has(w)));
  if (fresh) mood(MOOD[state]);
  document.title = `${title[lang()]} — Imbo`;
  // 刚按的那颗键换掉了，焦点挪到顶替它的那一颗上
  if (was instanceof HTMLElement && was.closest(".door-k") && !was.offsetParent) all(".door-k .key").find((k) => k.offsetParent)?.focus({ preventScroll: true });
}

/** 名字、人数这些填进两种语言里 */
function fill(key: string, [en, zh]: readonly [string, string]): void {
  for (const e of all(`[data-fill="${key}"]`)) e.textContent = e.closest("[data-l]")!.getAttribute("data-l") === "en" ? en : zh;
}
/** 有图放图，没图或者图坏了放名字的头几个字 */
function picture(at: HTMLElement, url: string | undefined, name: string, n: number): void {
  const word = () => { at.classList.add("is-word"); at.replaceChildren(Object.assign(document.createElement("span"), { textContent: [...name].slice(0, n).join("") })); };
  if (!url) return word();
  const img = Object.assign(new Image(), { alt: "", referrerPolicy: "no-referrer", onerror: word, src: url });
  at.classList.remove("is-word"); at.replaceChildren(img);
}

function open(p: Preview): void {
  const { group, by, member_count: n, sessions_online: live } = p, end = new Date(p.expires_at), soon = +end - Date.now() < 864e5;
  const day = (l: string) => new Intl.DateTimeFormat(l, { month: "long", day: "numeric", ...(soon && { hour: "numeric", minute: "2-digit" }) }).format(end);
  fill("by", [by.name, by.name]); fill("group", [group.name, group.name]); fill("until", [day("en"), day("zh-CN")]);
  fill("people", [n === 1 ? "1 person" : `${n} people`, `${n}个人`]); fill("online", live ? [` · ${live} session${live === 1 ? "" : "s"} online`, ` · ${live}个会话在线`] : ["", ""]);
  picture(one("[data-group]"), group.avatar_url, group.name, 2); picture(one("[data-by]"), by.avatar_url, by.name, 1);
  const note = one("[data-note]"); note.textContent = p.note ?? "";
  title = p.member ? [`Already in “${group.name}”`, `你已经在「${group.name}」里了`] : [`${by.name} invites you to “${group.name}”`, `${by.name}请你进「${group.name}」`];
  show(p.member ? "member" : "ok");
  if (p.note) hug([note]);
}

let timer = 0, tries = 0;
/** 过一会儿自己再读一次，越等越久，最多一分钟 */
const later = (s: State, wait = Math.min(3 * 2 ** tries++, 60)) => { show(s); clearTimeout(timer); timer = window.setTimeout(read, wait * 1000); };
async function read(): Promise<void> {
  clearTimeout(timer);
  try {
    const res = await fetch(`${import.meta.env.PUBLIC_IMBO_API ?? links.api}/v1/links/${code}`, { credentials: "include", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(12_000) });
    if (res.ok) return open(await res.json());
    if (res.status === 404) return show("missing");
    if (res.status === 410) return show(((await res.json()) as { reason?: string }).reason === "revoked" ? "revoked" : "expired");
    if (res.status === 429) return later("busy", Number(res.headers.get("retry-after")) || 20);
  } catch { /* 断网、超时，和下面服务器出错一样，等一会儿再读 */ }
  later("offline");
}

/** 剪贴板接得上「装完第一次打开」。同时放一份网址格式，iPhone 上的 App 不用读内容就知道里面是不是网址 */
function carry(): void {
  const box = Object.assign(document.createElement("textarea"), { value: here, readOnly: true }), put = (e: ClipboardEvent) => { e.clipboardData?.setData("text/plain", here); e.clipboardData?.setData("text/uri-list", here); e.preventDefault(); };
  box.style.cssText = "position:fixed;top:0;opacity:0"; document.body.append(box); box.select();
  document.addEventListener("copy", put, { once: true });
  if (!document.execCommand("copy")) { document.removeEventListener("copy", put); void navigator.clipboard?.writeText(here).catch(() => {}); }
  box.remove();
}
const gone = () => setTimeout(() => { went = true; shut = false; sessionStorage.setItem("went", "1"); show(); }, 400);

for (const a of all<HTMLAnchorElement>("a[data-act]")) {
  if (a.dataset.act === "get") a.href = android ? links.android : links.ios;
  if (a.dataset.act === "app") a.href = app;
  if (a.dataset.act === "web") a.href = `${links.web}/i/${code}`;
}
root.addEventListener("click", (e) => {
  const act = (e.target as Element).closest<HTMLElement>("[data-act]"), what = act?.dataset.act;
  if (what === "get") { if (invite) carry(); gone(); }
  if (what === "copy") { const at = document.activeElement as HTMLElement | null; carry(); at?.focus(); went = true; show(); if (invite) mood("copied"); }
  if (what === "again") { tries = 0; show("loading"); void read(); }
  if (what === "app" && phone) setTimeout(() => { if (document.visibilityState === "visible") { shut = true; show(); } }, 1800);
  if ((e.target as Element).closest("[data-lang]")) { page.lang = lang() ? "en" : "zh-CN"; try { localStorage.setItem("lang", page.lang); } catch { /* 不让存就只管这一次 */ } show(); }
});
addEventListener("online", () => { if (state === "offline") void read(); });
addEventListener("resize", () => { const n = one("[data-note]"); if (n?.offsetParent) hug([n]); });

if (!invite) show(phone ? "scan" : "pc");
else if (code) void read();
else show("missing");
