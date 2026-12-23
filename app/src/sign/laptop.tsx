/** The computer on a phone's pages; `app`: with Imbo open on it. `x`, `y`: the middle of its screen. */
export const Laptop = ({ x, y, k = 1, st = "off" }: { x: number; y: number; k?: number; st?: "off" | "app" }) => (
  <div className={`pw-lap is-${st}`} data-theme="light" style={{ transform: `translate(${x}px, ${y}px) scale(${k})` }}>
    <div className="pw-lid">
      <div className="pw-scr" />
    </div>
    <i className="pw-deck" />
  </div>
)
