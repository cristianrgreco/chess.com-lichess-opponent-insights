export function createEvent() {
  const listeners = new Set();
  return {
    addListener: (listener) => listeners.add(listener),
    removeListener: (listener) => listeners.delete(listener),
    tell: (...told) => listeners.forEach((listener) => listener(...told)),
  };
}
