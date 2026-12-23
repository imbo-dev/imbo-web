/** Where the server is: in dev the paths stay relative and Vite proxies /v1 to imbo-server (vite.config.ts); the built page on app.imbo.dev calls api.imbo.dev, which allows that one origin with cookies. */
export const API = import.meta.env.DEV ? "" : "https://api.imbo.dev"
