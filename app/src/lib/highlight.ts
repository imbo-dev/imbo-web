import { common, createLowlight } from "lowlight"

// highlight.js's common languages, for the code in messages. Only pages/inbox/markdown.tsx imports this, and only with
// import(), so it is a file of its own that loads when a message first needs it.
export const lowlight = createLowlight(common)
