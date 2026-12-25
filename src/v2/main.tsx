// Entry of the v2 interface (/v2): tiles, "Monarque" theme. The current interface (/) does not change.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/kanit/400.css";
import "@fontsource/kanit/500.css";
import "@fontsource/kanit/600.css";
import "./theme.css";
import "./styles.css";
import App from "./App.tsx";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
