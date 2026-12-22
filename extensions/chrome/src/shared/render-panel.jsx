import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

export const renderPanel = (container, panel) => createRoot(container).render(<StrictMode>{panel}</StrictMode>);
