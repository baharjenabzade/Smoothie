import "@fontsource/young-serif/latin-400.css";
import "@fontsource-variable/onest/wght.css";
import "@fontsource-variable/vazirmatn/wght.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/components.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
