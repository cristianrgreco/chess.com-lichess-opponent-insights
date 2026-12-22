export function stallFetch(isStalled = () => true) {
  const fetch = globalThis.fetch;
  vi.spyOn(globalThis, "fetch").mockImplementation((url, options) =>
    isStalled(url)
      ? new Promise((_, reject) => options.signal.addEventListener("abort", () => reject(options.signal.reason)))
      : fetch(url, options),
  );
}
