// Entry of the web interface. The Obsidian plugin shows the same one (extras/obsidian-plugin/src/view.tsx).
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/kanit/400.css";
import "@fontsource/kanit/500.css";
import "@fontsource/kanit/600.css";
import "./theme.css";
import "./styles.css";
import App from "./App.tsx";
import { DeviceGate } from "./devices/DeviceGate.tsx";
import { isEmbedded } from "./embedded.ts";

// Leaves room for the buttons of Scriptable (styles.css)
const { standalone = false } = navigator as Navigator & { standalone?: boolean };
document.documentElement.classList.toggle("embedded", isEmbedded(navigator.userAgent, standalone));

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <DeviceGate>
      <App />
    </DeviceGate>
  </StrictMode>,
);
