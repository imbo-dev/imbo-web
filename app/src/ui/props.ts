import type { State } from "@/data/store"
import type { Dev, Sheet, Ui } from "./state"

/** What everything drawn from the top is given: the server's data, how the page stands, and which of the two layouts it is in. */
export type View = { s: State; u: Ui; dev: Dev }
/** What is in the dialog, or the sheet from the bottom, called `N`. */
export type SheetOf<N extends Sheet["name"]> = View & { sheet: Extract<Sheet, { name: N }> }
