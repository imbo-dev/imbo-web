import { minAndroid, minIos, minMac, minWin } from "../config/links";
import { release } from "../config/release";
import { en as home } from "./en";
import { zh as homeZh } from "./zh";

/** 一颗键：大字、要求、右上角那个动作。sr 只念给读屏听，接在大字前面；about 是要求上面多说的几句，写在 Windows 最大的那颗上 */
export interface Cap { name: string; need: string; go: string; sr: string; about?: string }

const en = {
  path: "/download",
  tab: "Download Imbo for Mac, Windows, iPhone, Android and Linux",
  share: "Download Imbo",
  description: "Free apps for Mac, Windows, iPhone and Android. CLI for macOS, Linux and Windows.",
  title: ["Download", "Imbo"],
  lede: "Free with an email address.",
  inside: "Use the top-right menu to open in your browser.",
  copy: "Copy link", copied: "Copied. Paste in browser.",

  list: "Downloads",
  caps: {
    mac: { name: "Mac", need: `Apple silicon, ${minMac} or later`, go: "Download", sr: "Download Imbo for" },
    ios: { name: "iPhone", need: `${minIos} or later`, go: "Get", sr: "Get Imbo for" },
    android: { name: "Android", need: `${minAndroid} or later, 64-bit`, go: "Download", sr: "Download Imbo for" },
    cli: { name: "Command line", need: "macOS (including Intel) and Linux", go: "Copy", sr: "" },
    win: { name: "Windows", about: home.get.needWin, need: `${minWin} or later`, go: "Download", sr: "Download Imbo for" },
    wincli: { name: release.win ? "Command line" : "Command line (Windows preview)", about: release.win ? undefined : home.get.needWin, need: `PowerShell · ${minWin} or later, arm64 and x86_64${release.win ? "" : ". If Smart App Control is on in Windows\u00a011, it won’t install."}`, go: "Copy", sr: "" },
    web: { name: "Web app", need: "Any browser", go: "Open", sr: "Open the" },
  } as Record<"mac" | "ios" | "android" | "cli" | "win" | "wincli" | "web", Cap>,
  scan: "Scan on mobile", qr: "QR code for imbo.dev/download",

  /** 键盘下面那一行，一次露一句 */
  now: (day: string) => `Versions as of ${day}`,
  mac: "Downloading. If it stalls, retry. Setup below.",
  android: "Downloading. Retry if needed. Open the APK and allow installs from this browser if prompted.",
  pasted: "Copied. Run in Terminal to sign in and connect tools.",
  win: "Downloading unsigned installer. See Windows warnings below.",
  pastedWin: "Copied. Run in PowerShell to sign in and connect tools.",
  intel: "Intel Mac detected. Use the CLI.",
  all: "All versions", sums: "Command line checksums", web: "Web app",
  desk: "Install Imbo on the computer running your sessions.",
  send: "Copy desktop link", sent: "Link copied",
  push: "Android has no push notifications yet. Open Imbo for updates.",

  steps: {
    title: ["Mac", "setup"],
    open: { name: "Install", text: "Unzip, drag Imbo to Applications and launch there for automatic updates.", from: "Imbo", to: "Applications", alt: "Drag Imbo to Applications." },
    /** Windows 上换掉标题、第一步和第三步：下载完先要过几道警告才装得上。按钮上的字照系统里的写，smart 是「智能应用控制」开着时的情形 */
    win: {
      title: ["Windows", "setup"], name: "Install",
      open: "Unsigned installer. In Edge, select … → Keep → Delete ▾ → Keep anyway. Open the file and select More info → Run anyway.",
      smart: "Windows 11 Smart App Control blocks both app and CLI.",
      tools: "Connect Claude Code or Codex to list sessions.",
      alt: "The blue Windows window: first click More info, then Run anyway.", box: "Windows protected your PC", more: "More info", run: "Run anyway", stop: "Don’t run",
    },
    sign: { name: "Sign in", text: "Enter the 6-digit email code or scan with Imbo.", alt: "Email verification on desktop." },
    tools: { name: "Connect tools", text: "Select detected tools, including those in Claude and ChatGPT, to list sessions.", alt: "Connected tools and session counts." },
    more: "Use the same email on mobile. The CLI guides setup.",
    /** 字和命令一段隔一段 */
    again: ["Updates preserve sign-in. For CLI updates run ", "imbo update", ", then on Linux ", "imbo setup", ". Restart open sessions."],
    server: ["To stay online after logout, run ", "sudo loginctl enable-linger $USER", " once on Linux. Otherwise Imbo disconnects after ~10 seconds."],
  },
};

const zh: typeof en = {
  path: "/zh/download",
  tab: "下载 Imbo｜Mac、Windows、iPhone、安卓和 Linux",
  share: "下载 Imbo",
  description: "免费下载 Imbo，支持 Mac、Windows、iPhone、安卓和 Linux。",
  title: ["下载", "Imbo"],
  lede: "邮箱注册，免费使用。",
  inside: "右上角菜单 → 在浏览器中打开",
  copy: "复制链接", copied: "已复制，请粘贴至浏览器。",

  list: "下载",
  caps: {
    mac: { name: "Mac", need: `Apple芯片，${minMac}或更高版本`, go: "下载", sr: "下载Imbo：" },
    ios: { name: "iPhone", need: `${minIos}或更高版本`, go: "下载", sr: "下载Imbo：" },
    android: { name: "安卓", need: `${minAndroid}或更高版本，64位`, go: "下载", sr: "下载Imbo：" },
    cli: { name: "命令行", need: "macOS（含 Intel）及 Linux", go: "复制", sr: "" },
    win: { name: "Windows", about: homeZh.get.needWin, need: `${minWin}或更高版本`, go: "下载", sr: "下载Imbo：" },
    wincli: { name: release.win ? "命令行" : "命令行（Windows试用版）", about: release.win ? undefined : homeZh.get.needWin, need: `PowerShell · ${minWin}或更高版本，arm64和x86_64${release.win ? "" : "。Windows 11 智能应用控制会阻止安装。"}`, go: "复制", sr: "" },
    web: { name: "网页版", need: "浏览器直接访问", go: "打开", sr: "打开" },
  },
  scan: "手机扫码", qr: "imbo.dev/zh/download的二维码",

  now: (day) => `版本和大小截至${day}`,
  mac: "下载中，若无响应请重试。安装步骤见下方。",
  android: "下载中，若无响应请重试。打开 APK，按提示允许浏览器安装应用。",
  pasted: "已复制。粘贴到终端执行。",
  win: "下载中。未签名，详见下方。",
  pastedWin: "已复制。粘贴到 PowerShell 执行。",
  intel: "Intel Mac 仅支持命令行。",
  all: "全部版本", sums: "命令行的校验和", web: "网页版",
  desk: "请在运行会话的电脑上安装 Imbo。",
  send: "复制电脑端链接", sent: "链接已复制",
  push: "安卓暂无推送，请打开查看。",

  steps: {
    title: ["Mac", "安装指南"],
    open: { name: "安装", text: "解压后拖入「应用程序」再启动，以便自动更新。", from: "Imbo", to: "应用程序", alt: "将 Imbo 拖入「应用程序」。" },
    win: {
      title: ["Windows", "安装指南"], name: "安装",
      open: "安装包未签名。Edge 下载列表「…」→「保留」→「删除」旁的箭头→「仍然保留」。打开文件，选择「更多信息」→「仍要运行」。",
      smart: "Windows 11「智能应用控制」会拦截桌面端与 CLI。",
      tools: "接入 Claude Code 或 Codex 即可查看会话。",
      alt: "Windows「更多信息」→「仍要运行」。", box: "Windows已保护你的电脑", more: "更多信息", run: "仍要运行", stop: "不运行",
    },
    sign: { name: "登录", text: "邮箱 6 位验证码或 Imbo 扫码。", alt: "桌面端邮箱验证。" },
    tools: { name: "接入工具", text: "接入后显示会话，支持 Claude、ChatGPT 内置工具。", alt: "已接入的工具与会话数。" },
    more: "手机使用同一邮箱。命令行提供设置向导。",
    again: ["覆盖安装免重登。CLI 运行 ", "imbo update", "，Linux 还需运行 ", "imbo setup", "，再重启会话。"],
    server: ["Linux 服务器执行一次 ", "sudo loginctl enable-linger $USER", " 保持在线，否则注销约 10 秒后离线。"],
  },
};

export const download = { en, zh };
