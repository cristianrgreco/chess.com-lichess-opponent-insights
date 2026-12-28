export function invalidated() {
  throw new Error("Extension context invalidated.");
}

export const CHROME_AFTER_AN_UPDATE = {
  i18n: { getMessage: invalidated },
  runtime: {
    getURL: invalidated,
    sendMessage: invalidated,
    get onMessage() {
      return invalidated();
    },
  },
  storage: { local: { get: invalidated, set: invalidated }, sync: undefined },
};
