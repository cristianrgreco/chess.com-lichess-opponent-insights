import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

if (globalThis.Element) Element.prototype.scrollIntoView = () => {};

afterEach(cleanup);
