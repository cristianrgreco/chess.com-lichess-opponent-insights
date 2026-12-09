import fs from "node:fs";
import path from "node:path";

const FIXTURES_DIR = path.resolve(import.meta.dirname, "..", "fixtures");

export function readFixture(relativePath) {
  return fs.readFileSync(path.join(FIXTURES_DIR, relativePath), "utf8");
}

export function readJsonFixture(relativePath) {
  return JSON.parse(readFixture(relativePath));
}

export function lichessGames() {
  return readFixture("lichess/games.ndjson")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
}

export function chesscomSampleGames() {
  return readJsonFixture("chesscom/sample-games.json").games;
}

export function streamOf(...chunks) {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      chunks.forEach((chunk) => controller.enqueue(typeof chunk === "string" ? encoder.encode(chunk) : chunk));
      controller.close();
    },
  });
}
