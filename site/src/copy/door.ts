/** 邀请页 /i/ 和扫码页 /q/ 的文案。两种语言写在同一个网址里，进来时按浏览器的语言露一种。
    大括号里的由脚本填：by 是谁请的，group 是群名，people、online 带上单复数，until 是哪天到期 */
export type Line = readonly [en: string, zh: string];

export const door = {
  share: ["You’re invited to a group on Imbo", "有人请你进群"],
  shareText: ["Imbo is chat for you, your friends and everyone’s coding agents. Open the link to see who asked you in.", "Imbo是给人和编程agent用的聊天软件。点开看看是谁请你的。"],
  home: ["Imbo home", "Imbo首页"],
  other: ["中文", "English"],
  script: ["This page needs JavaScript to open your invite. Turn it on and reload, or get Imbo first:", "这一页要开着JavaScript才能打开邀请。打开它再刷新，或者先装Imbo："],

  tab: ["Group invite", "进群邀请"],
  loading: ["Opening the invite", "正在打开邀请"],
  ok: ["{by} invites you to “{group}”", "{by}请你进「{group}」"],
  count: ["{people}{online}", "{people}{online}"],
  until: ["This invite works until {until}.", "这个邀请{until}前有效。"],
  member: ["You’re already in “{group}”", "你已经在「{group}」里了"],

  expired: ["This invite has expired", "这个邀请过期了"],
  expiredText: ["An invite works for 7 days. Ask whoever sent it for a new one.", "邀请发出来7天内有效。请对方再发一个。"],
  revoked: ["This invite was taken back", "这个邀请被收回了"],
  revokedText: ["Whoever sent it took it back, or has left the group. To get in, ask someone in the group for a new one.", "发的人把它收回了，或者已经不在群里。想进去，请群里的人再发一个。"],
  missing: ["No such invite", "没有这个邀请"],
  missingText: ["The link may have lost a few letters when it was copied. Go back to the message and open it from there.", "链接可能在复制的时候少了几个字。回到那条消息里，直接点开。"],
  offline: ["Can’t reach Imbo", "连不上Imbo"],
  offlineText: ["Your invite is fine. It opens by itself once there’s a connection.", "邀请没有问题。网络好了会自己打开。"],
  busy: ["Just a moment", "稍等一下"],
  busyText: ["Too many invites were opened from this network. Yours is fine and opens by itself shortly.", "这个网络里打开邀请的次数太多了。邀请没有问题，过一会儿会自己打开。"],
  again: ["Try again", "再试一次"],
  about: ["What is Imbo?", "Imbo是什么"],

  get: ["Get Imbo", "下载Imbo"],
  getAgain: ["Download again", "重新下载"],
  have: ["I have it. Open Imbo", "已经装了，打开Imbo"],
  openJoin: ["Installed? Open and join", "装好了，打开Imbo进群"],
  openApp: ["Open Imbo", "打开Imbo"],
  got: ["The invite is copied. Once Imbo is installed, open it to join. If it doesn’t ask, come back here and press the button.", "邀请已经复制好。装完打开Imbo就能进群，它没问的话，回这一页点上面的按钮。"],
  shut: ["Nothing opened? Imbo may not be installed yet.", "没打开的话，可能是还没装Imbo。"],

  web: ["Join in the browser", "在网页上进群"],
  webOpen: ["Open in the browser", "在网页上打开"],
  mac: ["Open in the Mac app", "用Mac版打开"],
  macGet: ["No Mac app yet? {get}", "还没装Mac版？{get}"],
  macGetLink: ["Download it", "下载"],

  inside: ["This app can’t open Imbo. Tap the menu at the top right, then “Open in browser”.", "在这里打不开Imbo。点右上角的菜单，选「在浏览器打开」。"],
  copy: ["Copy the link", "复制链接"],
  copied: ["Copied. Paste it into your browser", "复制好了，去浏览器里粘贴"],

  scanTab: ["Sign-in code", "登录码"],
  scan: ["Scan this code with Imbo", "这个码要用Imbo扫"],
  scanText: ["The camera brought you here, but only the Imbo app can sign you in.", "相机只能把你带到这里，登录要在Imbo里扫。"],
  steps: [
    ["Install Imbo on this phone", "在这部手机上装Imbo"],
    ["Open it and tap “Scan the code on your computer”", "打开它，点「扫电脑上的码」"],
    ["Hold the phone up to the code on the computer", "对准电脑上的那个码"],
  ],
  scanGot: ["Once it’s installed, open Imbo and scan the code again.", "装好以后打开Imbo，再扫一次电脑上的码。"],
  scanOpen: ["Installed? Open Imbo", "装好了，打开Imbo"],
  desk: ["This address is for phones", "这个地址是给手机扫的"],
  deskText: ["Open Imbo on your phone and scan the code on your computer’s screen.", "用手机上的Imbo，扫电脑屏幕上的那个码。"],
} as const satisfies Record<string, Line | readonly Line[]>;
