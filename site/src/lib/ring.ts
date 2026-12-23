/** 价格那个零：一圈头像。长度单位都是那个大字的 em，构建时和浏览器里用同一份。
    头像正着放，所以间隔按横竖两个方向里走得多的那个算，拐弯的地方才不会叠上 */
export const W = 0.46, H = 0.7, SIZE = 0.12, GAP = 1.09, FIRST = 14;
/** 拐角多方：2 是椭圆，越大越方 */
const P = 2.6, N = 720;
const spot = (k: number) => { const a = (k / N) * 2 * Math.PI, s = Math.sin(a), c = Math.cos(a); return { x: (W / 2) * Math.sign(s) * Math.abs(s) ** (2 / P), y: (-H / 2) * Math.sign(c) * Math.abs(c) ** (2 / P) }; };
const far = [0];
for (let k = 1, a = spot(0); k <= N; k++) { const b = spot(k); far.push(far[k - 1]! + Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y))); a = b; }

/** 从最上面顺时针走到 u（0 到 1）的地方 */
export function at(u: number): { x: number; y: number } {
  const d = (u - Math.floor(u)) * far[N]!; let lo = 0, hi = N;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (far[m]! <= d) lo = m; else hi = m; }
  const a = spot(lo), b = spot(hi), k = (d - far[lo]!) / (far[hi]! - far[lo]! || 1);
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
}
/** 有 n 个的时候，每个缩到多大才排得下 */
export const fit = (n: number): number => Math.min(1, far[N]! / (n * GAP * SIZE));
