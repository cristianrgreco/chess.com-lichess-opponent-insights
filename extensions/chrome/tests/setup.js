import "./older-browser.js";
import "@/polyfills.js";
import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { createI18n } from "./chrome-messages.js";

vi.stubGlobal("chrome", { i18n: createI18n("en"), runtime: { id: "extension", getURL: (path) => path } });

vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));

vi.stubGlobal("navigation", new EventTarget());

vi.stubGlobal(
  "IntersectionObserver",
  class {
    observe() {}
    disconnect() {}
  },
);

afterEach(() => {
  cleanup();
});
