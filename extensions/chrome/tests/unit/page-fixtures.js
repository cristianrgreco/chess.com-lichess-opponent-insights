import fs from "node:fs";
import path from "node:path";

/**
 * Parses one of the e2e fixture game pages, optionally modified, into a Document.
 */
export function loadPage(name, modify) {
  const html = fs.readFileSync(path.join(import.meta.dirname, "..", "e2e", "pages", name), "utf8");
  const modified = modify ? modify(html) : html;
  if (modify && modified === html) {
    throw new Error("Page modification had no effect");
  }
  return new DOMParser().parseFromString(modified, "text/html");
}
