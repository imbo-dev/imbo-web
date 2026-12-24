import { jsx as make, jsxs as makes } from "react/jsx-runtime"
import { drawn } from "./draw"

export { Fragment } from "react/jsx-runtime"
export type { JSX } from "react/jsx-runtime"
export const jsx: typeof make = (type, props, key) => make(type, drawn(type, props), key)
export const jsxs: typeof makes = (type, props, key) => makes(type, drawn(type, props), key)
