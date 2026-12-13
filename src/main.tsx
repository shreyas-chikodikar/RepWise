import "./theme/global.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { App } from "./app/App";
import { startOffline } from "./offline/client";

const root = document.getElementById("root");
if (!root) {
  throw new Error("Missing #root in index.html");
}

const examples = import.meta.env.DEV ? (await import("./dev/homeExamples")).examples : undefined;
if (import.meta.env.PROD) startOffline();
createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <App examples={examples} />
    </BrowserRouter>
  </StrictMode>,
);
