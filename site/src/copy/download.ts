import { minAndroid, minIos, minMac, minWin } from "../config/links";
import { release } from "../config/release";
import { en as home } from "./en";
import { zh as homeZh } from "./zh";

/** 一颗键：大字、要求、右上角那个动作。sr 只念给读屏听，接在大字前面；about 是要求上面多说的几句，写在 Windows 最大的那颗上 */
export interface Cap { name: string; need: string; go: string; sr: string; about?: string }

const en = {
  path: "/download",
  tab: "Download Imbo for Mac, Windows, iPhone, Android and Linux",
  share: "Get Imbo for desktop and mobile",
  description: `Get free apps for Mac, iPhone and Android or the CLI for macOS and Linux. The Windows preview includes ${release.win ? "the app and CLI" : "only the CLI"}.`,
  title: ["Download", "Imbo"],
  lede: "Free with email signup.",
  inside: "Top-right menu → Open in browser",
  copy: "Copy link", copied: "Copied. Paste in browser.",

  list: "Downloads",
  caps: {
    mac: { name: "Mac", need: `Apple silicon, ${minMac} or later`, go: "Download", sr: "Download Imbo for" },
    ios: { name: "iPhone", need: `${minIos} or later`, go: "Get", sr: "Get Imbo for" },
    android: { name: "Android", need: `${minAndroid} or later, 64-bit`, go: "Download", sr: "Download Imbo for" },
    cli: { name: "CLI", need: "macOS (including Intel) and Linux", go: "Copy", sr: "" },
    win: { name: "Windows preview", about: home.get.needWin, need: `${minWin} or later`, go: "Download", sr: "Download Imbo for" },
    wincli: { name: release.win ? "CLI" : "CLI (Windows preview)", about: release.win ? undefined : home.get.needWin, need: `PowerShell · ${minWin} or later, arm64 and x86_64${release.win ? "" : ". If Smart App Control is on in Windows\u00a011, it won’t install."}`, go: "Copy", sr: "" },
    web: { name: "Web app", need: "Any browser", go: "Open", sr: "Open the" },
  } as Record<"mac" | "ios" | "android" | "cli" | "win" | "wincli" | "web", Cap>,
  scan: "Scan to download", qr: "QR code for imbo.dev/download",

  /** 键盘下面那一行，一次露一句 */
  now: (day: string) => `As of ${day}`,
  mac: "Downloading. Stalled? Retry. Setup below.",
  android: "Downloading. Stalled? Retry. Open the APK and allow browser installs if prompted.",
  pasted: "Run in Terminal.",
  win: "Downloading unsigned installer. Warnings below.",
  pastedWin: "Run in PowerShell.",
  intel: "Intel Mac? Use the CLI.",
  all: "Releases", sums: "CLI checksums", web: "Web app",
  desk: "Install Imbo where sessions run.",
  send: "Copy link", sent: "Link copied",
  push: "No Android push notifications. Open Imbo to check.",

  steps: {
    title: ["Mac", "setup"],
    open: { name: "Install", text: "Unzip, drag to Applications and open there for auto-updates.", from: "Imbo", to: "Applications", alt: "Drag Imbo to Applications." },
    /** Windows 上换掉标题、第一步和第三步：下载完先要过几道警告才装得上。按钮上的字照系统里的写，smart 是「智能应用控制」开着时的情形 */
    win: {
      title: ["Windows", "setup"], name: "Install",
      open: "Unsigned installer. Edge downloads → … → Keep → ▾ beside Delete → Keep anyway. Open it → More info → Run anyway.",
      smart: "Windows 11 Smart App Control blocks app and CLI.",
      tools: "Connect Claude Code or Codex to list sessions.",
      alt: "The blue Windows window: first click More info, then Run anyway.", box: "Windows protected your PC", more: "More info", run: "Run anyway", stop: "Don’t run",
    },
    sign: { name: "Sign in", text: "Enter the 6-digit email code or scan with Imbo.", alt: "Email verification on desktop." },
    tools: { name: "Connect tools", text: "Connect detected tools, including those in Claude and ChatGPT, to see sessions.", alt: "Connected tools and session counts." },
    guide: "Step-by-step guide",
    more: "Use one email across devices. CLI setup includes sign-in and tool selection.",
    /** 字和命令一段隔一段 */
    again: ["Updates preserve sign-in. CLI users run ", "imbo update", ", then on Linux ", "imbo setup", ". Restart sessions."],
    server: ["On Linux, run ", "sudo loginctl enable-linger $USER", " once. Otherwise Imbo disconnects ~10 seconds after logout."],
  },
};

const zh: typeof en = {
  path: "/zh/download",
  tab: "下载 Imbo｜Mac、Windows、iPhone、安卓和 Linux",
  share: "下载 Imbo 电脑端和手机端",
  description: `免费下载 Mac、iPhone 和安卓版 Imbo。macOS 和 Linux 可用命令行。Windows 预览版${release.win ? "提供桌面端和命令行" : "仅提供命令行"}。`,
  title: ["下载", "Imbo"],
  lede: "邮箱注册，免费。",
  inside: "右上角 → 用浏览器打开",
  copy: "复制链接", copied: "已复制，请粘贴到浏览器。",

  list: "下载",
  caps: {
    mac: { name: "Mac", need: `Apple芯片，${minMac}或更高版本`, go: "下载", sr: "下载Imbo：" },
    ios: { name: "iPhone", need: `${minIos}或更高版本`, go: "下载", sr: "下载Imbo：" },
    android: { name: "安卓", need: `${minAndroid}或更高版本，64位`, go: "下载", sr: "下载Imbo：" },
    cli: { name: "CLI", need: "macOS（含 Intel）及 Linux", go: "复制", sr: "" },
    win: { name: "Windows 预览版", about: homeZh.get.needWin, need: `${minWin}或更高版本`, go: "下载", sr: "下载Imbo：" },
    wincli: { name: release.win ? "CLI" : "CLI（Windows 预览版）", about: release.win ? undefined : homeZh.get.needWin, need: `PowerShell · ${minWin}或更高版本，arm64和x86_64${release.win ? "" : "。Windows 11 智能应用控制会阻止安装。"}`, go: "复制", sr: "" },
    web: { name: "网页版", need: "任意浏览器", go: "打开", sr: "打开" },
  },
  scan: "手机扫码", qr: "imbo.dev/zh/download的二维码",

  now: (day) => `截至${day}`,
  mac: "下载中。卡住请重试，安装见下方。",
  android: "下载中，卡住请重试。打开 APK，按提示允许浏览器安装。",
  pasted: "在终端运行。",
  win: "下载中。未签名，见下方。",
  pastedWin: "在 PowerShell 运行。",
  intel: "Intel Mac 用 CLI。",
  all: "全部版本", sums: "CLI 校验和", web: "网页版",
  desk: "运行会话的电脑也要装。",
  send: "复制链接", sent: "链接已复制",
  push: "安卓无推送，需打开查看。",

  steps: {
    title: ["Mac", "设置"],
    open: { name: "安装", text: "解压后拖进「应用程序」再启动，才能自动更新。", from: "Imbo", to: "应用程序", alt: "将 Imbo 拖入「应用程序」。" },
    win: {
      title: ["Windows", "设置"], name: "安装",
      open: "未签名。Edge 下载 →「…」→「保留」→「删除」旁的 ▾ →「仍然保留」。打开文件 →「更多信息」→「仍要运行」。",
      smart: "Windows 11「智能应用控制」会拦截桌面端和 CLI。",
      tools: "接入 Claude Code 或 Codex 看会话。",
      alt: "Windows「更多信息」→「仍要运行」。", box: "Windows已保护你的电脑", more: "更多信息", run: "仍要运行", stop: "不运行",
    },
    sign: { name: "登录", text: "用邮箱 6 位码或 Imbo 扫码。", alt: "桌面端邮箱验证。" },
    tools: { name: "接入", text: "接入后显示会话，含 Claude、ChatGPT 内置工具。", alt: "已接入的工具与会话数。" },
    guide: "图文安装指南",
    more: "手机用同一邮箱。CLI 引导登录和接入。",
    again: ["覆盖安装免重登。CLI 运行 ", "imbo update", "（Linux 还需 ", "imbo setup", "），再重启会话。"],
    server: ["Linux 上运行 ", "sudo loginctl enable-linger $USER", " 一次，否则注销约 10 秒后离线。"],
  },
};

export const download = { en, zh };
