import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { isInstalled, whenRemoved } from "@/shared/installed.js";

export async function renderPanel(container, panel) {
  if (!(await isInstalled())) return;
  const root = createRoot(container);
  whenRemoved(() => root.unmount());
  root.render(<StrictMode>{panel}</StrictMode>);
}
