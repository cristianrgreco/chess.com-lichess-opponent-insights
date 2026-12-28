import { createStore } from "@/engine/create-store.js";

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
  engineProblem: null,
};

const library = createStore(EMPTY);
export const { get: getLibrary, subscribe } = library;
export const updateLibrary = (changes) => library.set({ ...getLibrary(), ...changes });
export const emptyLibrary = (players = []) => updateLibrary({ ...EMPTY, players });

export const sharesRead = createStore(new Map());
