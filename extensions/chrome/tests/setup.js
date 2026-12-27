import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { createI18n } from "./chrome-messages.js";

vi.stubGlobal("chrome", { i18n: createI18n("en"), runtime: { getURL: (path) => path } });

afterEach(() => {
  cleanup();
});

globalThis.navigation = new EventTarget();
