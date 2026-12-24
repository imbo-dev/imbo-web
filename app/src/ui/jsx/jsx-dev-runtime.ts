import { jsxDEV as make } from "react/jsx-dev-runtime"
import { drawn } from "./draw"

export { Fragment } from "react/jsx-dev-runtime"
export type { JSX } from "react/jsx-dev-runtime"
export const jsxDEV: typeof make = (type, props, ...rest) => make(type, drawn(type, props), ...rest)
