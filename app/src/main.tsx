import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "./styles/index.css"
import { App, Broken } from "./App"
import { Guard } from "./ui/guard"
import { watchScreen } from "./ui/screen"

watchScreen()

// Not dead code: Safari may handle an answer from the server between React's two listeners for one `input`, and React then
// draws the box as it was before and loses what was just written, or keeps the letters an input method had replaced. With a
// listener on the event before that one, Safari handles the answer first.
addEventListener("beforeinput", () => {}, true)

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Guard lost={() => <Broken />}>
      <App />
    </Guard>
  </StrictMode>
)
