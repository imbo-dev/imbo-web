import names from "../brand/faces/names.json";

/** 会话的头像，编号见 brand 的 avatars/avatars.json。同一个会话在哪一屏都是同一张；加了新编号跑一次 pnpm brand */
export const roster = [
  "a001", "a008", "a015", "a030", "a109", "a020", "a067", // storefront
  "a006", "a057", "a016", "a071", "a074", // pay-gateway
  "a130", "a005", "a104", "a152", "a086", // ledger
  "a068", "a055", "a129", "a111", // ios-app
  "a024", "a144", "a087", "a153", // infra
  "a094", "a033", "a115", "a046", // growth-lab
  "a093", "a010", // docs-site
];
/** 对话里出场的几个。白色那个 agent 是兔子，黑色那个是乌鸦 */
export const cast = { storefront: "a014", orders: "a103", checkout: "a001", ios: "a068", coupon: "a008", refund: "a057", risk: "a016", billing: "a113" };

const files = import.meta.glob<string>("../brand/faces/*.svg", { query: "?url", import: "default", eager: true });
export const pic = (id: string): string => files[`../brand/faces/${id}.svg`]!;
/** 会话名的颜色跟着头像走 */
export const tint = (id: string): string => { const [day, night] = (names as Record<string, string[]>)[id]!; return `--nm:${day};--nm-d:${night}`; };
