/** Where the server is: in dev the paths stay relative and Vite proxies /v1 to imbo-server (vite.config.ts), or VITE_API names one that is asked across origins, as the built page asks; the built page on app.imbo.dev calls api.imbo.dev, which allows that one origin with cookies. */
export const API: string = import.meta.env.DEV ? (import.meta.env.VITE_API ?? "") : "https://api.imbo.dev"
