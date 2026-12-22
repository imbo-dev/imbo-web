/** 气泡贴着字：折了行的话，宽度收到最长的那一行。浏览器自己会留着整行的宽，右边空出一块。
    要配 text-wrap: balance，断出来的几行才差不多长 */
export function hug(bubbles: HTMLElement[], text: (b: HTMLElement) => HTMLElement = (b) => b): void {
  for (const b of bubbles) b.style.width = "";
  const wide = bubbles.map((b) => {
    const r = document.createRange(), s = getComputedStyle(b); r.selectNodeContents(text(b));
    const rows = [...r.getClientRects()]; if (!rows.length) return "";
    return `${Math.ceil(Math.max(...rows.map((q) => q.right)) - Math.min(...rows.map((q) => q.left)) + parseFloat(s.paddingLeft) + parseFloat(s.paddingRight)) + 1}px`;
  });
  bubbles.forEach((b, i) => { b.style.width = wide[i]!; });
}
