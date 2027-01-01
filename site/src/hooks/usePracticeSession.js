import { useState } from "react";
import { dayOf, isPuzzleOf, orderPuzzles, RESULTS, SET_SIZE } from "@/library/practice.js";
import { readPractised, savePractised } from "@/storage/saved.js";
import { passing } from "@/storage/browser-storage.js";

const SESSION = "practice-session";
const start = ({ pattern, site, speed }) => ({ pattern, site, speed, day: dayOf(), done: [], current: null });
const replaysSame = (saved, replayed) =>
  Object.entries(replayed).every(([name, value]) => (saved[name] ?? null) === value);

const isFinished = ({ done, summedUp }) => done.length >= SET_SIZE || done.length === summedUp;

function readSession(replayed) {
  try {
    const saved = passing.readJson(SESSION, null);
    if (!saved || !replaysSame(saved, replayed) || saved.day !== dayOf()) return start(replayed);
    const isDone = saved.done.some(({ key }) => key === saved.current);
    return isDone ? { ...saved, current: null } : saved;
  } catch {
    return start(replayed);
  }
}

export function rememberSummary(done) {
  const session = passing.readJson(SESSION, null);
  passing.saveJson(SESSION, { ...session, summedUp: done.length });
}

export function leaveFinishedSet() {
  const session = passing.readJson(SESSION, null);
  if (session && isFinished(session)) passing.saveJson(SESSION, start(session));
}

export function replayedWith(game) {
  const session = passing.readJson(SESSION, null);
  if (session?.day !== dayOf() || isFinished(session) || !session.done.some(({ key }) => isPuzzleOf(key, game)))
    return null;
  const { pattern, site, speed } = session;
  return { pattern, site, speed };
}

export function usePracticeSession(replayed, puzzles) {
  const [session, setSession] = useState(() => readSession(replayed));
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
    startAgain: () => change(start(replayed)),
  };
}
