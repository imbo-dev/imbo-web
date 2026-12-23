/** 全站的外链。标了「占位」的在 2.0 上线那天换成真的，只改这里 */
export const links = {
  /** 占位：桌面端还没发布，等 2.0 的安装包地址 */
  mac: "https://github.com/imbo-dev/imbo/releases/latest",
  /** 占位：上架前是 TestFlight 公测 */
  ios: "https://testflight.apple.com/join/et9J8G5m",
  /** 占位：上架前是 GitHub 发布页里的安装包 */
  android: "https://github.com/imbo-dev/imbo/releases/latest",
  /** 占位：命令行的自架说明，2.0 文档站有了再换 */
  selfHost: "https://github.com/imbo-dev/imbo#self-hosting",
  github: "https://github.com/imbo-dev/imbo",
  license: "https://github.com/imbo-dev/imbo/blob/main/LICENSE",
  support: "support@imbo.dev",
  stats: "https://api.imbo.dev/v1/stats",
} as const;

/** 桌面端最低的系统版本，照 imbo-desktop 的 scripts/pack.sh 写。桌面端只有 Apple 芯片的包，命令行两种 Mac 都有 */
export const minMac = "macOS\u00a012";

/** 占位：隐私政策和服务条款页首的日期，写 2.0 上线那天 */
export const lawDate = "December 23, 2026";

export const install = "curl -fsSL https://imbo.dev/install | sh";
