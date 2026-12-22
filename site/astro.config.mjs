import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://imbo.dev",
  // /privacy 由 Pages 用 privacy.html 应答，/zh/ 用 zh/index.html，所以按源文件的层级出文件
  build: { format: "preserve", assets: "assets", inlineStylesheets: "always" },
  trailingSlash: "ignore",
  devToolbar: { enabled: false },
  server: { host: "127.0.0.1", port: 4391 },
});
