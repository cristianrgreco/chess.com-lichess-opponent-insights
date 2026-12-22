const EMPTY = {
  players: [],
  lists: {},
  stories: new Map(),
  areStoriesReady: false,
  isChecking: false,
  isLoadingOlder: false,
  olderProblem: null,
  beingRead: new Set(),
  hasFailed: false,
};
let library = EMPTY;
const listeners = new Set();

export const getLibrary = () => library;

export function updateLibrary(changes) {
  library = { ...library, ...changes };
  listeners.forEach((listener) => listener());
}

export const emptyLibrary = (players = []) => updateLibrary({ ...EMPTY, players });

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
