import fs from "node:fs";
import path from "node:path";

const FIXTURES_DIR = path.resolve(import.meta.dirname, "..", "fixtures");

/** Real Chess.com/Lichess responses, recorded with scripts/record-fixtures.js */
export function readFixture(relativePath) {
  return fs.readFileSync(path.join(FIXTURES_DIR, relativePath), "utf8");
}

export function readJsonFixture(relativePath) {
  return JSON.parse(readFixture(relativePath));
}

/** 20 Lichess games (blitz 3+2) */
export function lichessGames() {
  return readFixture("lichess/games.ndjson")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
}

/** 40 Chess.com games with every kind of result, increments and draws */
export function chesscomSampleGames() {
  return readJsonFixture("chesscom/sample-games.json").games;
}

/** A stream that emits the given strings as separate chunks, like a network response body. */
export function streamOf(...chunks) {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      chunks.forEach((chunk) => controller.enqueue(typeof chunk === "string" ? encoder.encode(chunk) : chunk));
      controller.close();
    },
  });
}
