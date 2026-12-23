import { Stage, type Bubble } from "./stage";

/** 正在送的那句话：一小块固定在视口上的画布，气泡飞到哪，它跟到哪。
    只有气泡那么大，所以在长页面上一路开着也不费劲 */
export class Courier {
  private stage: Stage;
  private w = 0;
  private h = 0;
  private on = true;

  /** along 是它一路经过的几节，走远了这块画布就放掉 */
  static create(size: number, along: Element[]): Courier | null {
    const canvas = document.createElement("canvas");
    canvas.className = "courier";
    canvas.setAttribute("aria-hidden", "true");
    const stage = Stage.create(canvas, along);
    return stage && new Courier(canvas, stage, size);
  }
  private constructor(private canvas: HTMLCanvasElement, stage: Stage, size: number) {
    this.stage = stage;
    this.resize(size);
    document.body.append(canvas);
  }
  /** size 是气泡最大时的宽 */
  resize(size: number): void {
    this.w = Math.ceil(Math.max(size * 1.36, 340)); this.h = Math.ceil(Math.max(size * 1.02, 260));
    Object.assign(this.canvas.style, { width: `${this.w}px`, height: `${this.h}px` });
    this.stage.resize(this.w, this.h, Math.min(devicePixelRatio, 2));
  }
  ready(): boolean { return this.stage.ready(); }
  /** x、y 是视口坐标 */
  show(b: Bubble, dark: number, shade: number): void {
    if (!this.on) { this.on = true; this.canvas.hidden = false; }
    this.canvas.style.transform = `translate3d(${(b.x - this.w / 2).toFixed(2)}px,${(b.y - this.h / 2).toFixed(2)}px,0)`;
    this.stage.begin();
    this.stage.draw([], { ...b, x: this.w / 2, y: this.h / 2 }, { dark, shade });
  }
  hide(): void { if (this.on) { this.on = false; this.canvas.hidden = true; } }
}
