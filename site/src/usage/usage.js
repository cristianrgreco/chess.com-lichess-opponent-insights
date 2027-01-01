import { speedOf } from "@insights/clocks.js";
import { readHasExtension, readLanguage } from "@/storage/saved.js";
import { lasting, passing } from "@/storage/browser-storage.js";
import { APP_NAME, LONGEST_AWAY_MS, LONGEST_MESSAGE, LONGEST_WAIT_MS, PAGE, RATING_BAND } from "@/usage/contract.js";
import { readDevice } from "@/usage/device.js";
import { sendReport } from "@/usage/reports.js";
import { detectLanguage } from "@/text/index.js";

const DAY_MS = 86_400_000;
const FLUSH_MS = 15_000;
const MOST_ERRORS = 3;
const MOST_POSITIONS = 3;
const USAGE = "usage";
const UNCOUNTED = "uncounted";
const LEFT = "left";
const BUILD = (import.meta.env.VITE_BUILD ?? "local").slice(0, 7);

const today = () => Math.floor(Date.now() / DAY_MS);
const weekOf = (day) => Math.floor((day + 3) / 7);
const monthOf = (day) => new Date(day * DAY_MS).toISOString().slice(0, 7);

export const readIsUncounted = () => lasting.get(UNCOUNTED) === "true";
export function saveIsUncounted(isUncounted) {
  lasting.set(UNCOUNTED, String(isUncounted));
  if (isUncounted) lasting.set(USAGE, "{}");
}

let isForgotten = false;
export function whyNeverCounted() {
  if (navigator.globalPrivacyControl) return "signal";
  return lasting.isKept(USAGE) ? null : "storage";
}
const isCounted = () => !isForgotten && !readIsUncounted() && whyNeverCounted() === null;

export const sendCount = (report) => isCounted() && sendReport(report);
const sendWithDevice = (report) => sendCount({ ...report, ...readDevice(), build: BUILD });
const languageShown = () => readLanguage() ?? detectLanguage();

const readUsage = () => lasting.readJson(USAGE, {});
const saveUsage = (changes) => lasting.saveJson(USAGE, { ...readUsage(), ...changes });

function findSource() {
  const flags = new URLSearchParams(window.location.hash.slice(1));
  if (flags.has("card") || flags.get("from") === "card") return "card";
  const app = new URLSearchParams(window.location.search).get("ref") ?? "";
  if (APP_NAME.test(app)) return app;
  if (!document.referrer) return "direct";
  const { hostname } = new URL(document.referrer);
  return hostname === window.location.hostname ? "direct" : hostname;
}

function reportVisit() {
  const { first, last } = readUsage();
  const day = today();
  if (!isCounted() || last === day) return;
  saveUsage({ first: first ?? day, last: day });
  const from = findSource();
  sendWithDevice({
    type: "visit",
    isNew: first === undefined,
    isFirstThisWeek: last === undefined || weekOf(last) !== weekOf(day),
    isFirstThisMonth: last === undefined || monthOf(last) !== monthOf(day),
    weeks: Math.floor((day - (first ?? day)) / 7),
    from,
    language: languageShown(),
    hasExtension: from === "card" || readHasExtension(),
  });
}

export function reportPlayer({ site, players, timeControl }) {
  const { rating } = players.you;
  const { rated = {} } = readUsage();
  if (!isCounted() || !rating || !timeControl || rated[site] === today()) return;
  saveUsage({ rated: { ...rated, [site]: today() } });
  sendCount({
    type: "player",
    site,
    rating: Math.floor(rating / RATING_BAND) * RATING_BAND,
    speed: speedOf(site, timeControl),
  });
}

const waiting = new Map();
let timer = null;

export function forgetUsage() {
  isForgotten = true;
  waiting.clear();
  clearTimeout(timer);
}

function flush() {
  clearTimeout(timer);
  timer = null;
  if (waiting.size === 0) return;
  const { used } = readUsage();
  const known = used?.day === today() ? used.counts : {};
  const counts = Object.fromEntries(waiting);
  const before = Object.fromEntries(Object.keys(counts).map((name) => [name, known[name] ?? 0]));
  waiting.clear();
  if (!isCounted()) return;
  const totals = Object.fromEntries(Object.entries(counts).map(([name, times]) => [name, times + before[name]]));
  saveUsage({ used: { day: today(), counts: { ...known, ...totals } } });
  sendCount({ type: "use", counts, before });
}

export function countUse(name) {
  if (!isCounted()) return;
  waiting.set(name, (waiting.get(name) ?? 0) + 1);
  timer ??= setTimeout(flush, FLUSH_MS);
}

const withoutAddresses = (message) => message.replace(/\S*[/@#?=]\S*/g, "…").slice(0, LONGEST_MESSAGE);

export const reportAnalysis = ({ moves, ms = null, storyMs = null, leftMs = null, leftTo = null, cardKind = null }) =>
  sendWithDevice({ type: "analysis", moves, ms, storyMs, leftMs, leftTo, cardKind });

const upToTheLongest = (ms) => (ms === null ? null : Math.min(LONGEST_WAIT_MS, ms));

export const reportAnswer = ({ ms = null, leftMs = null, hadStockfish }) =>
  sendWithDevice({ type: "answer", ms: upToTheLongest(ms), leftMs: upToTheLongest(leftMs), hadStockfish });

const toSeconds = (ms) => (ms === null ? null : Math.floor(ms / 1000) * 1000);

export function reportLeaving({ game, moves, storyMs, leftMs, cardKind }) {
  const isHidden = document.visibilityState === "hidden";
  reportAnalysis({ moves, storyMs, leftMs, leftTo: isHidden ? "elsewhere" : "page", cardKind });
  if (isHidden && isCounted()) passing.saveJson(LEFT, { game, leftAt: Date.now(), leftMs, storyMs, cardKind });
}

export function reportReturnTo(game) {
  const left = passing.readJson(LEFT, null);
  if (left?.game !== game) return false;
  if (left.leftAt === undefined) return true;
  passing.saveJson(LEFT, { game });
  const { leftAt, leftMs, storyMs, cardKind } = left;
  const awayMs = Math.min(LONGEST_AWAY_MS, Math.max(0, Date.now() - leftAt));
  sendWithDevice({
    type: "return",
    awayMs: toSeconds(awayMs),
    leftMs: toSeconds(leftMs),
    storyMs: toSeconds(storyMs),
    cardKind,
  });
  return true;
}

const positionsIn = ({ stack = "" }) =>
  Array.from(String(stack).matchAll(/:(\d+:\d+)\)?$/gm), ([, position]) => position)
    .slice(0, MOST_POSITIONS)
    .join(" ");
const isPageBlank = () => !document.getElementById("root")?.hasChildNodes();

const wasOnPurpose = (error) => error?.name === "AbortError";
const isInOurCode = (error) => String(error?.stack).includes(`${window.location.origin}/assets/`);

let errors = 0;
export function reportError(error) {
  if (!isCounted() || errors >= MOST_ERRORS || wasOnPurpose(error)) return;
  errors++;
  const [where = "home"] = window.location.pathname.split("/").filter(Boolean);
  const message = withoutAddresses(`${error?.name ?? "Error"}: ${error?.message ?? error}`);
  sendWithDevice({
    type: "error",
    message,
    where: PAGE.test(where) ? where : "other",
    at: positionsIn(error ?? {}) || null,
    isBlank: isPageBlank(),
    language: languageShown(),
  });
}

export function reportProblem(problem, { site, err }) {
  countUse(`problem_${problem}`);
  sendWithDevice({ type: "problem", problem, site, answer: err.answer ?? null });
  if (err.answer === undefined) reportError(err);
}

const reportUncaught = (error) => isInOurCode(error) && reportError(error);

export function listenForErrors() {
  window.addEventListener("error", ({ error }) => reportUncaught(error));
  window.addEventListener("unhandledrejection", ({ reason }) => reportUncaught(reason));
}

export function startCounting() {
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && flush());
  reportVisit();
}
