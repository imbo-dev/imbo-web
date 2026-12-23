/** 手机切到别的应用、显卡重启，系统会把显卡画布收走，浏览器就在原处盖一块白板。
    收走时先把画布藏起来，还回来时里面什么都没了，由 back 从头编译 */
export function revive(canvas: HTMLCanvasElement, gone: () => void, back: () => void): void {
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); canvas.style.visibility = "hidden"; gone(); });
  canvas.addEventListener("webglcontextrestored", () => { canvas.style.visibility = ""; back(); });
}
