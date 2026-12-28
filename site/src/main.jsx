import "./polyfills.js";
import "./usage/listen.js";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/archivo/index.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/buttons.css";
import "./styles/blanks.css";
import { App } from "./App.jsx";
import { startCounting } from "./usage/usage.js";

startCounting();

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
