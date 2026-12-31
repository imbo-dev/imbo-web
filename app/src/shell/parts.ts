import { later } from "@/lib/later"

// The files the app comes in: what is seen before signing in, the app itself, what opens over it, the admin pages, the steps to connect an assistant, and the page that lets it in.
export const sign = later(() => import("@/sign/sign"))
export const home = later(() => import("./home"))
export const rest = later(() => import("./rest"))
export type Rest = typeof import("./rest")
export const admin = later(() => import("@/admin/admin"))
export const connect = later(() => import("@/assistants/connect"))
export const allow = later(() => import("@/assistants/allow"))
