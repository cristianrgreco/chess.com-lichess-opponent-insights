import { useState } from "react";
import { dayOf, orderPuzzles, RESULTS, SET_SIZE } from "@/library/practice.js";
import { readPractised, savePractised } from "@/storage/saved.js";
import { passing } from "@/storage/browser-storage.js";

const SESSION = "practice-session";
const start = (pattern) => ({ pattern, day: dayOf(), done: [], current: null });

function readSession(pattern) {
  try {
    const saved = passing.readJson(SESSION, null);
    if (saved?.pattern !== pattern || saved.day !== dayOf()) return start(pattern);
    const isDone = saved.done.some(({ key }) => key === saved.current);
    return isDone ? { ...saved, current: null } : saved;
  } catch {
    return start(pattern);
  }
}

export function leaveFinishedSet() {
  const session = passing.readJson(SESSION, null);
  if (session?.done.length >= SET_SIZE) passing.saveJson(SESSION, start(session.pattern));
}

export function usePracticeSession(pattern, puzzles) {
  const [session, setSession] = useState(() => readSession(pattern));
  const [practised, setPractised] = useState(readPractised);

  function change(next) {
    passing.set(SESSION, JSON.stringify(next));
    setSession(next);
  }

  const { done } = session;
  const waiting = orderPuzzles(puzzles, practised).filter(({ key }) => !done.some((other) => other.key === key));
  const current = puzzles.find(({ key }) => key === session.current) ?? null;
  if (!current && done.length < SET_SIZE && waiting.length > 0) setSession({ ...session, current: waiting[0].key });

  return {
    done,
    current,
    waiting: waiting.filter(({ key }) => key !== session.current).length,
    record(result) {
      if (done.some(({ key }) => key === session.current)) return;
      const all = { ...readPractised(), [session.current]: { result, day: dayOf() } };
      savePractised(all);
      setPractised(all);
      change({ ...session, done: [...done, { key: session.current, result }] });
    },
    skip() {
      const all = { ...readPractised(), [session.current]: { result: RESULTS.shown, day: dayOf() } };
      savePractised(all);
      setPractised(all);
      change({ ...session, done: [...done, { key: session.current, result: RESULTS.shown }], current: null });
    },
    next: () => change({ ...session, current: null }),
    startAgain: () => change(start(pattern)),
  };
}
