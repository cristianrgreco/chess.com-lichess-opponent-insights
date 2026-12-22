const reachable = (find) => ({
  get(key) {
    try {
      return find().getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      find().setItem(key, value);
    } catch (err) {
      console.log("Couldn't save in the browser", err);
    }
  },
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
    try {
      find().clear();
    } catch (err) {
      console.log("Couldn't clear the browser's storage", err);
    }
  },
});

export const lasting = reachable(() => window.localStorage);
export const passing = reachable(() => window.sessionStorage);
