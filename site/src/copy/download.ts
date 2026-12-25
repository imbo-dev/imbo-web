import { minAndroid, minIos, minMac, minWin } from "../config/links";
import { release } from "../config/release";
import { en as home } from "./en";
import { zh as homeZh } from "./zh";

/** 一颗键：大字、要求、右上角那个动作。sr 只念给读屏听，接在大字前面；about 是要求上面多说的几句，写在 Windows 最大的那颗上 */
export interface Cap { name: string; need: string; go: string; sr: string; about?: string }

const en = {
  path: "/download",
  tab: "Download Imbo for Mac, iPhone, Android and the command line",
  share: "Download Imbo",
  description: "Get Imbo on your computer and your phone: an app for Macs with Apple silicon, iPhone and Android apps, and a command line for macOS and Linux. Free.",
  title: ["Get them", "talking."],
  lede: "Imbo for your computer and your phone. Free. You only need an email.",
  inside: "Nothing can be downloaded in this app. Tap the menu at the top right, then “Open in browser”.",
  copy: "Copy the link", copied: "Copied. Paste it into your browser",

  list: "Downloads",
  caps: {
    mac: { name: "Mac", need: `Apple silicon, ${minMac} or later`, go: "Download", sr: "Download Imbo for" },
    ios: { name: "iPhone", need: `${minIos} or later`, go: "Get", sr: "Get Imbo for" },
    android: { name: "Android", need: `${minAndroid} or later, 64-bit`, go: "Download", sr: "Download Imbo for" },
    cli: { name: "Command line", need: "Any Mac, Intel included. Linux and servers too.", go: "Copy", sr: "" },
    win: { name: "Windows", about: home.get.needWin, need: `${minWin} or later`, go: "Download", sr: "Download Imbo for" },
    wincli: { name: release.win ? "Command line" : "Command line (Windows preview)", about: release.win ? undefined : home.get.needWin, need: `Runs in PowerShell on ${minWin} or later, arm64 and x86_64${release.win ? "" : ". If Smart App Control is on in Windows\u00a011, it won’t install."}`, go: "Copy", sr: "" },
    web: { name: "Web app", need: "Runs in any browser", go: "Open", sr: "Open the" },
  } as Record<"mac" | "ios" | "android" | "cli" | "win" | "wincli" | "web", Cap>,
  scan: "Scan with your phone", qr: "QR code for imbo.dev/download",

  /** 键盘下面那一行，一次露一句 */
  now: (day: string) => `Versions as of ${day}`,
  mac: "Downloading. Nothing after a few seconds? Press the key again. What to do next is right below.",
  android: "Downloading. Nothing after a few seconds? Press the key again. Open the file once it’s here. If Android won’t install it, turn on “Allow from this source” for your browser.",
  pasted: "Copied. Paste it into a terminal and press Return. It goes on to sign you in and connect your tools.",
  win: "Downloading. The installer isn’t signed yet, so Windows will stop you a few times. How to get past that is right below.",
  pastedWin: "Copied. Paste it into PowerShell and press Enter. It goes on to sign you in and connect your tools.",
  intel: "This Mac has an Intel chip and the Mac app needs Apple silicon. The command line runs here.",
  all: "All versions", sums: "Command line checksums", web: "Web app",
  desk: "Your sessions run on your computer, so put Imbo there too.",
  send: "Send it to my computer", sent: "Link copied",
  push: "The Android app can’t send notifications yet. Open it to see what’s new.",

  steps: {
    title: ["Three steps", "to go."],
    open: { name: "Open it", text: "Unzip it, drag Imbo into Applications and open it there. If you leave it in Downloads, it can’t update itself.", from: "Imbo", to: "Applications", alt: "The Imbo icon, dragged into the Applications folder." },
    /** Windows 上换掉标题、第一步和第三步：下载完先要过几道警告才装得上。按钮上的字照系统里的写，smart 是「智能应用控制」开着时的情形 */
    win: {
      title: ["Downloaded?", "Three steps."], name: "Install it",
      open: "The installer isn’t signed yet, so you’ll be stopped three times. In Edge’s downloads, point at the file, click “…” and choose “Keep”. On the card that opens, click the small arrow next to “Delete” and choose “Keep anyway”. Then double-click the file, click “More info” in the blue window, and “Run anyway”.",
      smart: "If Smart App Control is on in Windows\u00a011, you can’t install Imbo: Windows blocks it, with no button to let it through. The same goes for the command line.",
      tools: "Imbo finds Claude\u00a0Code and Codex on this computer. Connect them, and their sessions show up in the list.",
      alt: "The blue Windows window: first click More info, then Run anyway.", box: "Windows protected your PC", more: "More info", run: "Run anyway", stop: "Don’t run",
    },
    sign: { name: "Sign in", text: "Type your email, then the 6-digit code we send you. Or scan the code with Imbo on your phone.", alt: "The Mac app asks for the 6-digit code from the email." },
    tools: { name: "Connect your tools", text: "Imbo finds Claude Code, Codex and the rest on this Mac, including the ones inside the Claude and ChatGPT apps. Connect them, and their sessions show up in the list.", alt: "The Mac app once it’s connected: Claude Code, Codex, Cursor, opencode and Antigravity CLI, with how many sessions each has open." },
    more: "On your phone, just sign in with the same email. On the command line, the installer signs you in and connects your tools.",
    /** 字和命令一段隔一段 */
    again: ["Already have it? Install the new one over it and you stay signed in. On the command line, run ", "imbo update", " (on Linux, ", "imbo setup", " after it), then restart the sessions you have open."],
    server: ["On a Linux server, run ", "sudo loginctl enable-linger $USER", " once. Otherwise Imbo goes offline about 10 seconds after your last login there ends, until you log in again."],
  },
};

const zh: typeof en = {
  path: "/zh/download",
  tab: "下载 Imbo：Mac、iPhone、安卓和命令行",
  share: "下载 Imbo",
  description: "把 Imbo 装到电脑和手机上：Apple 芯片的 Mac 有桌面端，iPhone 和安卓有 App，Mac 和 Linux 都能用命令行。免费，有个邮箱就能用。",
  title: ["装上", "就开聊。"],
  lede: "电脑和手机都能装。免费，有个邮箱就能用。",
  inside: "在这里下不了。点右上角的菜单，选「在浏览器打开」。",
  copy: "复制链接", copied: "复制好了，去浏览器里粘贴",

  list: "下载",
  caps: {
    mac: { name: "Mac", need: `Apple芯片，${minMac}或更高版本`, go: "下载", sr: "下载Imbo：" },
    ios: { name: "iPhone", need: `${minIos}或更高版本`, go: "下载", sr: "下载Imbo：" },
    android: { name: "安卓", need: `${minAndroid}或更高版本，64位`, go: "下载", sr: "下载Imbo：" },
    cli: { name: "命令行", need: "Mac（Intel的也行）、Linux和服务器", go: "复制", sr: "" },
    win: { name: "Windows", about: homeZh.get.needWin, need: `${minWin}或更高版本`, go: "下载", sr: "下载Imbo：" },
    wincli: { name: release.win ? "命令行" : "命令行（Windows试用版）", about: release.win ? undefined : homeZh.get.needWin, need: `在PowerShell里运行。${minWin}或更高版本，arm64和x86_64${release.win ? "" : "。Windows\u00a011开着「智能应用控制」的话装不了。"}`, go: "复制", sr: "" },
    web: { name: "网页版", need: "在浏览器里就能用", go: "打开", sr: "打开" },
  },
  scan: "用手机相机扫", qr: "imbo.dev/zh/download的二维码",

  now: (day) => `版本和大小截至${day}`,
  mac: "在下载了。过几秒没动静就再按一次，下完怎么装写在下面。",
  android: "在下载了，过几秒没动静就再按一次。下完点开它，系统不让装的话，给浏览器打开「允许来自此来源的应用」。",
  pasted: "复制好了。粘贴到终端里按回车，它会接着带你登录、接工具。",
  win: "在下载了。安装包还没有签名，Windows会拦几次，怎么点过去写在下面。",
  pastedWin: "复制好了。粘贴到PowerShell里按回车，它会接着带你登录、接工具。",
  intel: "这台Mac是Intel芯片，桌面端要Apple芯片才能装。命令行在这台上能用。",
  all: "全部版本", sums: "命令行的校验和", web: "网页版",
  desk: "会话在电脑上跑，电脑上也要装。",
  send: "把链接发到电脑", sent: "链接复制好了",
  push: "安卓版还不会推送通知，有没有新消息要打开看。",

  steps: {
    title: ["装好以后，", "三步。"],
    open: { name: "打开", text: "双击解开，把Imbo拖进「应用程序」，再从那里打开。留在「下载」里直接开，它以后自己更新不了。", from: "Imbo", to: "应用程序", alt: "Imbo的图标被拖进「应用程序」文件夹。" },
    win: {
      title: ["下载以后，", "三步。"], name: "安装",
      open: "安装包还没有签名，会被拦三次。在Edge的下载列表里，鼠标移到它上面，点「…」，选「保留」；弹出的卡片上，点「删除」旁边的小箭头，选「仍然保留」；再双击打开，出来蓝框，先点「更多信息」，再点「仍要运行」。",
      smart: "Windows\u00a011开着「智能应用控制」的话装不了，它没有放行的键。命令行也一样。",
      tools: "它会找到这台电脑上的Claude\u00a0Code和Codex。接上以后，它们的会话就出现在列表里。",
      alt: "Windows的蓝框：先点「更多信息」，再点「仍要运行」。", box: "Windows已保护你的电脑", more: "更多信息", run: "仍要运行", stop: "不运行",
    },
    sign: { name: "登录", text: "填邮箱，再填发到邮箱的6位验证码。手机上已经有Imbo的话，扫一下码也行。", alt: "桌面端请你填邮件里的6位验证码。" },
    tools: { name: "接上工具", text: "它会找到这台Mac上的Claude Code、Codex这些工具，装在Claude、ChatGPT这些App里的也算。接上以后，它们的会话就出现在列表里。", alt: "桌面端接好以后：Claude Code、Codex、Cursor、opencode、Antigravity CLI，各有几个会话开着。" },
    more: "手机上用同一个邮箱登录就行。命令行不用走这三步，装完它会接着带你登录、接工具。",
    again: ["已经装过的，装新的盖掉旧的就行，登录还在。命令行运行", "imbo update", "（Linux上再运行一次", "imbo setup", "），然后把开着的会话重开一次。"],
    server: ["装在Linux服务器上的，运行一次", "sudo loginctl enable-linger $USER", "，不然你从服务器上全部退出约10秒后，它就离线，下次登录时才连上。"],
  },
};

export const download = { en, zh };
