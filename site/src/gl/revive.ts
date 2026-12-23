/** 离开视口几屏就放掉画布。要比 main.ts 里取脚本的距离远，免得刚建好就放 */
const REACH = "200% 0px";

/** 显卡画布的来去。手机上同时能开的显卡画布有限，滚远了就放掉，快到了再要回来；
    手机切到别的应用、显卡重启，系统也会把它收走。没有画布的时候浏览器会在原处盖一块白板，所以先藏起来；
    还回来时里面什么都没了，由 back 从头编译。near 是这块画布替谁画的，它们都远了才放 */
export function revive(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext, gone: () => void, back: () => void, near: Element[] = [canvas]): void {
  const hold = gl.getExtension("WEBGL_lose_context"), here = new Set(near); let far = false, mine = false;
  const drop = () => { mine = true; hold?.loseContext(); };
  // 「收走了」那条消息发完才要得回来，所以晚一拍
  const take = () => { setTimeout(() => { if (mine && !far && gl.isContextLost()) hold?.restoreContext(); }); };
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); canvas.style.visibility = "hidden"; gone(); take(); });
  canvas.addEventListener("webglcontextrestored", () => { if (far) return drop(); mine = false; canvas.style.visibility = ""; back(); });
  const watch = new IntersectionObserver((es) => {
    for (const e of es) here[e.isIntersecting ? "add" : "delete"](e.target);
    if (far === !here.size) return;
    far = !far; if (!far) take(); else if (!gl.isContextLost()) drop();
  }, { rootMargin: REACH });
  for (const e of near) watch.observe(e);
}
