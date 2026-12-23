/** 放进剪贴板，回放没放成。聊天软件里的浏览器常常没有 navigator.clipboard，退回老办法：选中一个看不见的框再复制 */
export async function put(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* 往下走 */ }
  const at = document.activeElement as HTMLElement | null, box = Object.assign(document.createElement("textarea"), { value: text, readOnly: true });
  box.style.cssText = "position:fixed;top:0;opacity:0"; document.body.append(box); box.select();
  const ok = document.execCommand("copy"); box.remove(); at?.focus({ preventScroll: true });
  return ok;
}
