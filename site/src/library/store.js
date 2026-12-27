const EMPTY = {
  players: [],
  lists: {},
  stories: new Map(),
  areStoriesReady: false,
  isChecking: false,
  asking: new Set(),
  isLoadingOlder: false,
  olderProblem: null,
  beingRead: new Set(),
  batch: { id: 0, read: new Set() },
  hasFailed: false,
};

function createStore(state) {
  const listeners = new Set();
  return {
    get: () => state,
    set(next) {
      state = next;
      listeners.forEach((listener) => listener());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

const library = createStore(EMPTY);
export const { get: getLibrary, subscribe } = library;
export const updateLibrary = (changes) => library.set({ ...getLibrary(), ...changes });
export const emptyLibrary = (players = []) => updateLibrary({ ...EMPTY, players });

export const sharesRead = createStore(new Map());
