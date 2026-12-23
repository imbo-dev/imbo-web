// scripts/faces.mjs 从吉祥物的 faces.json 里挑出来写的，不手改
import type { Eye } from "./stage";

/** 平常 */
export const OPEN: Eye = { w: 21, h: 50, bend: 0, tilt: 0, lid: 0, slant: 0, x: 30, y: 6 };
/** 做完了 */
export const SMILE: Eye = { w: 53, h: 15.6, bend: 25, tilt: 0, lid: 0, slant: 0, x: 30, y: 1 };
/** 睡着 */
export const SHUT: Eye = { w: 49, h: 15, bend: -22, tilt: 0, lid: 0, slant: 0, x: 30, y: -3 };
