/** 邀请页 /i/ 和扫码页 /q/ 的文案。两种语言写在同一个网址里，进来时按浏览器的语言露一种。
    大括号里的由脚本填：by 是谁请的，group 是群名，people、online 带上单复数，until 是哪天到期 */
export type Line = readonly [en: string, zh: string];

export const door = {
  share: ["Imbo group invite", "Imbo 群邀请"],
  shareText: ["Join teammates and coding agents on Imbo.", "和同事、编程助手一起聊。"],
  home: ["Imbo home", "Imbo 首页"],
  other: ["中文", "English"],
  script: ["Enable JavaScript and reload, or install Imbo.", "开启 JavaScript 后刷新，或安装 Imbo。"],

  tab: ["Group invite", "群邀请"],
  loading: ["Opening…", "加载中…"],
  ok: ["{by} invites you to “{group}”", "{by} 请你加入「{group}」"],
  count: ["{people}{online}", "{people}{online}"],
  until: ["Valid until {until}", "{until} 前有效"],
  member: ["Already in “{group}”", "已加入「{group}」"],

  expired: ["Invite expired", "邀请已过期"],
  expiredText: ["Invites last 7 days. Ask for another.", "7 天有效，请对方重发。"],
  revoked: ["Invite withdrawn", "邀请已撤销"],
  revokedText: ["The sender withdrew it or left. Ask a member to resend.", "对方已撤销邀请或退群，请群友重发。"],
  missing: ["Invite not found", "未找到邀请"],
  missingText: ["Incomplete link? Open the original message.", "请点原消息里的链接。"],
  offline: ["Can’t reach Imbo", "连接失败"],
  offlineText: ["Retrying when online.", "联网后自动打开。"],
  busy: ["Too many requests", "访问太频繁"],
  busyText: ["Retrying shortly.", "稍后自动重试。"],
  again: ["Retry", "重试"],
  about: ["About Imbo", "了解 Imbo"],

  get: ["Get Imbo", "下载 Imbo"],
  getAgain: ["Download again", "重新下载"],
  have: ["Open Imbo", "打开 Imbo"],
  openJoin: ["Join in Imbo", "用 Imbo 入群"],
  openApp: ["Open Imbo", "打开 Imbo"],
  got: ["Invite copied. Open Imbo after installation. No prompt? Join here.", "邀请已复制。装好后打开 Imbo，没提示就回来入群。"],
  shut: ["Check that Imbo is installed.", "请确认已安装 Imbo。"],

  web: ["Join in browser", "网页入群"],
  webOpen: ["Open in browser", "网页打开"],
  mac: ["Open on Mac", "用 Mac 版打开"],
  macGet: ["Not installed? {get}", "没装？{get}"],
  macGetLink: ["Download for Mac", "下载 Mac 版"],

  inside: ["Top-right menu → Open in browser", "右上角菜单 → 在浏览器中打开"],
  copy: ["Copy link", "复制链接"],
  copied: ["Copied. Paste in browser.", "已复制，去浏览器粘贴。"],

  scanTab: ["Sign-in code", "登录码"],
  scan: ["Scan with Imbo", "用 Imbo 扫码"],
  scanText: ["Only Imbo can sign you in.", "系统相机无法登录。"],
  steps: [
    ["Install Imbo", "安装 Imbo"],
    ["Tap “Scan computer code”", "选择「扫描电脑二维码」"],
    ["Scan your computer’s code", "扫电脑上的码"],
  ],
  scanGot: ["Open Imbo and rescan.", "装好后用 Imbo 重扫。"],
  scanOpen: ["Open Imbo", "打开 Imbo"],
  desk: ["Use your phone", "请用手机扫码"],
  deskText: ["Scan your computer’s code with Imbo.", "用 Imbo 扫电脑上的登录码。"],
} as const satisfies Record<string, Line | readonly Line[]>;
