const refuse = () => {
  throw new DOMException("Access is denied for this document.", "SecurityError");
};

export function blockStorage() {
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(window, "localStorage", "get").mockImplementation(refuse);
  vi.spyOn(window, "sessionStorage", "get").mockImplementation(refuse);
  vi.stubGlobal("indexedDB", { open: refuse, deleteDatabase: refuse });
}
