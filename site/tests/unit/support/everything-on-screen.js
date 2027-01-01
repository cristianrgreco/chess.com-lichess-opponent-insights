export function putEverythingOnScreen() {
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(onChange) {
        this.onChange = onChange;
      }
      observe() {
        this.onChange([{ isIntersecting: true }]);
      }
      disconnect() {}
    },
  );
}
