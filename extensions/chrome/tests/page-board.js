import { vi } from "vitest";

const extension = globalThis.chrome;
vi.stubGlobal("chrome", undefined);
await import("@/chesscom/page-board.iife.js");
vi.stubGlobal("chrome", extension);
