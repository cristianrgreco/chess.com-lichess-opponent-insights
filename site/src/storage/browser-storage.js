const reachable = (find, unsaved = new Map(), refused = new Set()) => ({
  get(key) {
    try {
      return unsaved.get(key) ?? find().getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      find().setItem(key, value);
      unsaved.delete(key);
      refused.delete(key);
    } catch (err) {
      unsaved.set(key, String(value));
      refused.add(key);
      console.log("Couldn't save in the browser", err);
    }
  },
  isKept: (key) => !refused.has(key),
  readJson(key, fallback) {
    try {
      return JSON.parse(this.get(key)) ?? fallback;
    } catch {
      return fallback;
    }
  },
  saveJson(key, value) {
    this.set(key, JSON.stringify(value));
  },
  clear() {
    unsaved.clear();
    try {
      find().clear();
      refused.clear();
    } catch (err) {
      console.log("Couldn't clear the browser's storage", err);
    }
  },
});

export const lasting = reachable(() => window.localStorage);
export const passing = reachable(() => window.sessionStorage);

window.addEventListener("storage", ({ key }) => {
  const isClearedInAnotherTab = key === null;
  if (isClearedInAnotherTab) passing.clear();
});
