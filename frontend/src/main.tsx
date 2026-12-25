import "@fontsource/young-serif/latin-400.css";
import "@fontsource-variable/onest/wght.css";
import "@fontsource-variable/baloo-bhaijaan-2/wght.css";
import "@fontsource-variable/estedad/wght.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/components.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { loadEnglish } from "./lib/dicts";
import { watchErrors } from "./lib/monitor";

watchErrors();

// someone who chose English gets it before the first paint, not a flash of Persian
let english = false;
try { english = JSON.parse(localStorage.getItem("smoothie:prefs") || "{}").lang === "en"; } catch { /* unreadable prefs: Persian */ }
(english ? loadEnglish().catch(() => undefined) : Promise.resolve()).then(() =>
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  ));
