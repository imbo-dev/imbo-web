import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import { fileURLToPath } from "node:url"

export default defineConfig({
  plugins: [react()],
  // What it draws is made in src/ui/jsx. Said here and not to the plugin, which would pack it ahead with what comes from npm,
  // and `pnpm dev` would go on with the old one after a change to it.
  oxc: { jsx: { importSource: "@/ui/jsx" } },
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  // Pictures and fonts stay files of their own: written into the styles they would hold up the first page.
  build: { assetsInlineLimit: 0 },
  server: {
    // imbo-server only takes sign-in requests from IMBO_WEB_ORIGIN, so the page always runs at one address,
    // http://localhost:5190 when no --port is given.
    port: 5190,
    strictPort: true,
    // Same origin for the API: the session cookie and the Origin check both just work, for the live connection
    // (/v1/events, a WebSocket) as well. IMBO_API picks another server.
    proxy: { "/v1": { target: process.env.IMBO_API ?? "http://127.0.0.1:18080", ws: true } },
  },
})
