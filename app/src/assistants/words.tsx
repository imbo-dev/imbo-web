import { currentLang, t } from "@/i18n"
import type { Home } from "./homes"

/** What it is told so that it listens. The words for a site are short: in Chinese they break after a comma. */
export function Words({ home, quoted }: { home: Home; quoted?: boolean }) {
  const zh = currentLang() === "zh", [a, b] = !quoted ? ["", ""] : zh ? ["「", "」"] : ["“", "”"], all = a + t(home.word) + b
  if (!zh || !home.web) return all
  return all.match(/[^，。]+[，。]?」?/g)!.map((x) => (
    <span key={x} className="tie-w">
      {x}
    </span>
  ))
}
