/** GitHub 上最新的那次发布，下面的文件名每次都一样，所以这些地址不用跟着版本改 */
const latest = "https://github.com/imbo-dev/imbo/releases/latest";

/** 全站的外链。标了「占位」的在 2.0 上线那天换成真的，只改这里 */
export const links = {
  latest,
  /** 桌面端安装包，imbo-desktop 的 scripts/release.sh 传上去的。第一次发布之前这个地址是 404 */
  mac: `${latest}/download/Imbo-macos-aarch64.zip`,
  /** Windows 桌面端安装包，两种芯片各一个。x86_64 那个在 ARM 的电脑上也能装，认不出芯片时就给它 */
  win: `${latest}/download/Imbo-windows-x86_64.exe`,
  winArm: `${latest}/download/Imbo-windows-aarch64.exe`,
  /** 占位：上架前是 TestFlight 公测 */
  ios: "https://testflight.apple.com/join/et9J8G5m",
  /** 安卓安装包，App 仓库的 scripts/android.sh 传上去的 */
  android: `${latest}/download/Imbo-android.apk`,
  /** 自架说明，两种语言的 README 各有一节 */
  selfHost: { en: "https://github.com/imbo-dev/imbo#self-hosting", zh: "https://github.com/imbo-dev/imbo/blob/main/README.zh.md#自己架服务器" },
  github: "https://github.com/imbo-dev/imbo",
  license: "https://github.com/imbo-dev/imbo/blob/main/LICENSE",
  support: "support@imbo.dev",
  stats: "https://api.imbo.dev/v1/stats",
  web: "https://app.imbo.dev",
  api: "https://api.imbo.dev",
} as const;

/** 桌面端最低的系统版本，照 imbo-desktop 的 scripts/pack.sh 写。桌面端只有 Apple 芯片的包，命令行两种 Mac 都有 */
export const minMac = "macOS\u00a012";
/** 手机最低的系统版本，照 App 仓库的 ios/Podfile 和 android/build.gradle 写。安卓包只有 64 位的 */
export const minIos = "iOS\u00a016.4", minAndroid = "Android\u00a09";
/** 照 Claude Code 的要求写，桌面端的安装包查的也是这一版 */
export const minWin = "Windows\u00a010\u00a01809";

/** 隐私政策和服务条款页首的日期，写 2.0 上线那天 */
export const lawDate = "December 25, 2026";

export const install = "curl -fsSL https://imbo.dev/install | sh";
/** 在 PowerShell 里跑 */
export const installWin = "irm https://imbo.dev/install.ps1 | iex";
