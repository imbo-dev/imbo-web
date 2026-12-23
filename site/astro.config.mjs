import { defineConfig } from "astro/config";

/** 海报图和分享图的底稿。只在本机开发时能打开，不进正式构建 */
const lab = {
  name: "lab",
  hooks: {
    "astro:config:setup": ({ command, injectRoute }) => {
      if (command === "dev") for (const p of ["poster", "og"]) injectRoute({ pattern: `/lab/${p}`, entrypoint: `./src/lab/${p}.astro` });
    },
  },
};

export default defineConfig({
  site: "https://imbo.dev",
  // /privacy 由 Pages 用 privacy.html 应答，/zh/ 用 zh/index.html，所以按源文件的层级出文件。
  // 带不带斜杠在线上由 Pages 一跳归一；ignore 只让开发服务器两种写法都认
  build: { format: "preserve", assets: "assets", inlineStylesheets: "always" },
  trailingSlash: "ignore",
  devToolbar: { enabled: false },
  server: { host: "127.0.0.1", port: 4391 },
  integrations: [lab],
  // 接入说明（src/docs/*.md）。颜色用变量，跟着亮暗走；代码块第一行语言后面写的文件名带到 data-name 上
  markdown: {
    shikiConfig: { theme: "css-variables", transformers: [{ name: "name", pre(node) { const m = this.options.meta?.__raw?.trim(); if (m) node.properties["data-name"] = m; } }] },
  },
  // 小图标也单独出文件，不变成一遍遍重复的 data URI。cssTarget 给老内核补前缀：国内安卓自带的浏览器还停在 Chrome 115，不认不带前缀的 mask
  vite: { build: { assetsInlineLimit: 0, cssTarget: ["chrome111", "safari16.4", "firefox114"] } },
});
