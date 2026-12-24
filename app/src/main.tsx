import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "./styles/index.css"
import { App, Broken } from "./App"
import { Guard } from "./ui/guard"
import { watchScreen } from "./ui/screen"

watchScreen()

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Guard lost={() => <Broken />}>
      <App />
    </Guard>
  </StrictMode>
)
