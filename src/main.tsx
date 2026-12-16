import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource-variable/figtree/index.css";
import "@fontsource-variable/figtree/wght-italic.css";
import "katex/dist/katex.min.css";
import "./index.css";
import App from "./App";
import { initTheme } from "./lib/theme";
import { initGlobalShortcut } from "./lib/globalShortcut";
import { initMascotIdle } from "./lib/mascot";
import { isPickerWindow } from "./lib/picker";
import { Picker } from "./components/tools/Picker";
import { ComputerHud, hudText } from "./components/tools/ComputerUse";

initTheme();
if (!isPickerWindow && !hudText) {
  initGlobalShortcut();
  initMascotIdle();
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    {hudText ? <ComputerHud /> : isPickerWindow ? <Picker /> : <App />}
  </React.StrictMode>,
);
