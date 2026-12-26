// Entry of the web interface: tiles, "Monarque" theme. The former one (src/App.tsx) only lives in the Obsidian plugin.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/kanit/400.css";
import "@fontsource/kanit/500.css";
import "@fontsource/kanit/600.css";
import "./theme.css";
import "./styles.css";
import App from "./App.tsx";
import { DeviceGate } from "./devices/DeviceGate.tsx";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <DeviceGate>
      <App />
    </DeviceGate>
  </StrictMode>,
);
