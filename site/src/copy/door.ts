/** 邀请页 /i/ 和扫码页 /q/ 的文案。两种语言写在同一个网址里，进来时按浏览器的语言露一种。
    大括号里的由脚本填：by 是谁请的，group 是群名，people、online 带上单复数，until 是哪天到期 */
export type Line = readonly [en: string, zh: string];

export const door = {
  share: ["Imbo group invitation", "Imbo 群邀请"],
  shareText: ["View your invitation to chat with teammates and coding agents.", "查看 Imbo 群邀请。"],
  home: ["Imbo home", "Imbo 首页"],
  other: ["中文", "English"],
  script: ["Enable JavaScript and reload, or install Imbo.", "启用 JavaScript 后刷新，或安装 Imbo。"],

  tab: ["Group invitation", "群邀请"],
  loading: ["Opening…", "加载中…"],
  ok: ["{by} invites you to “{group}”", "{by} 邀请你加入「{group}」"],
  count: ["{people}{online}", "{people}{online}"],
  until: ["Valid until {until}", "有效期至 {until}"],
  member: ["Already in “{group}”", "已加入「{group}」"],

  expired: ["Invitation expired", "邀请已过期"],
  expiredText: ["Valid for 7 days. Request a new link.", "有效期 7 天，请重新索取。"],
  revoked: ["Invitation withdrawn", "邀请已撤销"],
  revokedText: ["The sender withdrew it or left. Ask a member for another.", "邀请已撤销或邀请人已退群，请索取新链接。"],
  missing: ["Invitation not found", "未找到邀请"],
  missingText: ["Link incomplete? Open the original message.", "请从原消息打开。"],
  offline: ["Imbo unavailable", "连接失败"],
  offlineText: ["Reopens when online.", "联网后自动打开。"],
  busy: ["Too many requests", "访问过于频繁"],
  busyText: ["Retrying shortly.", "稍后自动重试。"],
  again: ["Retry", "重试"],
  about: ["About Imbo", "了解 Imbo"],

  get: ["Get Imbo", "下载 Imbo"],
  getAgain: ["Download again", "重新下载"],
  have: ["Open Imbo", "打开 Imbo"],
  openJoin: ["Open Imbo to join", "打开 Imbo 加入"],
  openApp: ["Open Imbo", "打开 Imbo"],
  got: ["Invite copied. Open Imbo after setup. No prompt? Join here.", "已复制。安装后打开 Imbo，无提示时返回此页加入。"],
  shut: ["Didn’t open? Check installation.", "请确认已安装 Imbo。"],

  web: ["Join online", "网页入群"],
  webOpen: ["Open in browser", "网页打开"],
  mac: ["Open on Mac", "用 Mac 版打开"],
  macGet: ["Need Imbo? {get}", "尚未安装？{get}"],
  macGetLink: ["Download for Mac", "下载 Mac 版"],

  inside: ["Choose “Open in browser” from the top-right menu.", "右上角菜单 → 在浏览器中打开"],
  copy: ["Copy link", "复制链接"],
  copied: ["Copied. Paste in browser.", "已复制，请粘贴至浏览器。"],

  scanTab: ["Sign-in code", "登录码"],
  scan: ["Scan with Imbo", "请用 Imbo 扫码"],
  scanText: ["Only Imbo can confirm sign-in.", "系统相机无法确认登录。"],
  steps: [
    ["Install Imbo", "安装 Imbo"],
    ["Tap “Scan computer code”", "选择「扫描电脑二维码」"],
    ["Scan the desktop code", "扫描电脑端登录码"],
  ],
  scanGot: ["Open Imbo and rescan.", "安装后用 Imbo 重新扫码。"],
  scanOpen: ["Open Imbo", "打开 Imbo"],
  desk: ["Phone required", "请使用手机"],
  deskText: ["Scan the desktop code with Imbo.", "用手机上的 Imbo 扫描电脑端登录码。"],
} as const satisfies Record<string, Line | readonly Line[]>;
