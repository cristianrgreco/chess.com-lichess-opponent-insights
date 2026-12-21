import { moveNumber, notation } from "@insights/board.js";
import { hasClocks, isMine, lastClock, settledMaterial } from "@insights/game.js";
import { LEVELS } from "@insights/story.js";
import { isFound } from "../game/moments.js";
import { sentenceCase } from "./index.js";

const WINNING = 80;
const OPENING_PLIES = 20;
const SHORTEST_WITH_OPENING = 26;
const LONG_THINK_SHARE = 0.1;
const CONTROL = 58;
const LEVEL = 45;
const LOST = 10;
const LATEST_SAME_MOVE = 8;
const WORD_JOINER = "\u2060";
const PARTS_OF_A_MINUTE = { 15: "¼", 30: "½", 45: "¾", 90: "1½" };

export const formatClock = (seconds) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
const formatMinutes = (seconds) => {
  if (PARTS_OF_A_MINUTE[seconds]) return PARTS_OF_A_MINUTE[seconds];
  return seconds % 60 === 0 ? seconds / 60 : formatClock(seconds);
};
export const formatTimeControl = ({ initial, increment }) => `${formatMinutes(initial)}+${increment}`;
export const siteName = (site) => (site === "lichess" ? "Lichess" : "Chess.com");
export const moveName = (game, ply) => notation(ply, game.moves[ply].san).replace("…", `…${WORD_JOINER}`);
export const nameMove = (ply, san) => notation(ply, san).replace("…", `…${WORD_JOINER}`);
const round = Math.round;
const isPlain = (level) => level === LEVELS.plain;

export function describeOutcome({ t }, game) {
  const key = `outcome_${game.result}_${game.ending}`;
  const known = ["checkmate", "resignation", "time"].includes(game.ending) && game.result !== "drew";
  return t(known ? key : `outcome_${game.result}_any`, { as: t(`as_${game.side}`) });
}

const NAMED_ENDINGS = ["checkmate", "resignation", "time"];

export const describeResult = ({ t }, { result, ending }) =>
  t(NAMED_ENDINGS.includes(ending) && result !== "drew" ? `row_${result}_${ending}` : result);

export function describeOpponent({ t }, { players: { opponent } }) {
  const { name, rating } = opponent;
  return t("against", { opponent: `${name || t("opponentFallback")}${rating ? ` (${rating})` : ""}` });
}

export function describeHeadline(text, game, { story, level, moments }) {
  const { t, has, language } = text;
  if (!story.headline) return t("headline_tooShort");
  const { kind, ...params } = story.headline;
  const reason = moments.find(({ isTurn }) => isTurn)?.reason;
  if (isPlain(level) && reason?.kind === "missesPiece" && isMine(game, story.turn)) {
    return t("headline_missedPiece", { piece: reason.piece });
  }
  const variants = [isPlain(level) && `headline_${kind}_plain`, params.result && `headline_${kind}_${params.result}`];
  const key = variants.find((variant) => variant && has(variant)) ?? `headline_${kind}`;
  return t(key, {
    ...params,
    ...(params.moves && { movesCount: language.countMoves(params.moves) }),
    ...(params.low !== undefined && { low: round(params.low) }),
  });
}

const THEIRS_TOLD_BY_YOUR_ANSWER = ["gainsTime", "shouldCastle", "wrongRecapture"];

const kindToTell = ({ mine, reason: { kind } }) =>
  !mine && THEIRS_TOLD_BY_YOUR_ANSWER.includes(kind) ? "better" : kind;

export function describeReason(text, game, moment, level, { isRevealed = false } = {}) {
  const { ply, mine, reason } = moment;
  const kind = kindToTell(moment);
  const { t, has, language } = text;
  const move = moveName(game, ply);
  const params = {
    ...reason,
    move,
    best: reason.best && nameMove(ply, reason.best),
    reply: reason.reply && nameMove(ply + 1, reason.reply),
    ...("gain" in reason && { trade: reason.gain ? language.trade(reason) : t("material") }),
    ...(reason.within && { within: language.within(reason.within) }),
    ...(reason.targets && { targets: language.targets(reason.targets, mine) }),
    ...(reason.moves && { movesCount: language.countMoves(reason.moves) }),
    ...(reason.kind === "pieceMovedIntoDanger" && { square: game.moves[ply].uci.slice(2, 4) }),
  };
  const suffix =
    (reason.moves === 1 && "_now") ||
    (reason.kind === "kingAttack" && reason.checks && "_checks") ||
    (kind === "better" && !reason.reply && "_noReply") ||
    (kind === "better" && isFound(game, moment) && "_found") ||
    "";
  const owner = mine ? "why" : "their";
  const plainKey = `${mine ? "plain" : "plainTheir"}_${kind}${suffix}`;
  const teaser = `${mine ? "tease" : "teaseTheir"}_${kind}${suffix}`;
  const isHidden = !isRevealed && !isFound(game, moment) && has(teaser);
  return t(isPlain(level) && has(plainKey) ? plainKey : isHidden ? teaser : `${owner}_${kind}${suffix}`, params);
}

export function describeMoment(text, game, { level, hook }, moment, { isRevealed = false } = {}) {
  const { t } = text;
  if (hook?.ply === moment.ply && hook.kind === "missedMate") return [t("mateHere")];
  if (hook?.ply === moment.ply && hook.kind === "theyMissedMate") return [t("mateMissed")];
  const isAboutTaking = moment.isOnCard && hook?.ply === moment.ply && Boolean(hook.capture);
  return [
    describeReason(text, game, moment, level, { isRevealed }),
    ...(isAboutTaking && isRevealed ? describeCapture(text, hook, moment, level) : []),
    ...(moment.isOnCard && moment.mine && !isAboutTaking ? describeYourMove(text, game, moment, { isRevealed }) : []),
    ...(moment.mine || isAboutTaking ? [] : describeYourAnswer(text, game, moment)),
  ];
}

function describeCapture({ t }, hook, { mine, reason }, level) {
  const { piece, capture, chance } = hook;
  if (reason.kind === "notAMistake") return [t(mine ? "takingNoBetter" : "takingNoBetterForThem", { piece })];
  if (isPlain(level) || reason.kind === "missesPiece") return [];
  return [t(mine ? "couldTake" : "theyCouldTake", { piece, capture, chance: round(chance) })];
}

export function formatMoves(start, moves) {
  return moves
    .map((san, i) => {
      const ply = start + i;
      if (ply % 2 === 0) return nameMove(ply, san);
      return i === 0 ? nameMove(ply, san) : san;
    })
    .join(" ");
}

export function describeChance({ t }, chance) {
  if (chance >= 75) return t("winning");
  if (chance >= 60) return t("better");
  if (chance > 40) return t("even");
  return t(chance > 25 ? "worse" : "losing");
}

export function describeSwing(text, { before, after }, level) {
  const { t } = text;
  if (!isPlain(level)) return t("swing", { before: round(before), after: round(after) });
  const [was, is] = [before, after].map((chance) => describeChance(text, chance));
  return was === is ? "" : sentenceCase(t("plainSwing", { before: was, after: is }));
}

export function describeDecision(text, game, analysis, { isRevealed = false } = {}) {
  const { story } = analysis;
  const special = SPECIAL_DECISIONS[story.headline?.kind] ?? SPECIAL_DECISIONS[story.kind];
  if (special) return special(text, game, analysis);
  if (story.turn === null) return describeNoMoment(text, analysis);
  return describeTurn(text, game, analysis, isRevealed);
}

const SPECIAL_DECISIONS = {
  outOfTimeAhead: describeLostOnTime,
  savedByClock: describeWonOnTime,
  resignedEven: describeResignation,
  outplayed: describeSlide,
  evenDraw: describeEvenDraw,
  theyGaveUp: describeGift,
  theyResignedEven: describeGift,
  winningDraw: describeWinningDraw,
};

export function losingMove({ isFinal }, { before }) {
  if (isFinal) return "decided";
  return before >= WINNING ? "letGo" : "lostLead";
}

function describeTurn(text, game, analysis, isRevealed) {
  const { t } = text;
  const { story, level, moments } = analysis;
  const moment = moments.find(({ isTurn }) => isTurn);
  const number = moveNumber(story.turn);
  const isGood = game.result === "won";
  const heading =
    game.result === "drew"
      ? moment.mine
        ? "letGo"
        : "turned"
      : !isGood
        ? losingMove(story, moment)
        : story.kind === "comeback"
          ? "turned"
          : isFound(game, moment)
            ? "chanceTaken"
            : "yourChance";
  return {
    heading: t(heading, { number }),
    swing: describeSwing(text, moment, level),
    isGood: moment.after >= moment.before,
    sentences: [
      describeReason(text, game, moment, level, { isRevealed }),
      ...(moment.mine
        ? describeYourMove(text, game, moment, { isRevealed })
        : describeTheirMove(text, game, analysis, moment)),
    ],
  };
}

function describeYourMove({ tCount }, game, { ply, reason }, { isRevealed }) {
  const { spent, clock } = game.moves[ply];
  const later = [2, 4, 6, LATEST_SAME_MOVE].find((plies) => game.moves[ply + plies]?.uci === reason.bestUci);
  if (later && isRevealed) return [tCount("tooLate", later / 2, { move: reason.best })];
  if (spent === null) return [];
  const seconds = Math.max(1, round(spent));
  return game.initial > 0 && spent >= game.initial * LONG_THINK_SHARE
    ? [tCount("thoughtFor", seconds, { left: formatClock(clock) })]
    : [tCount("playedIn", seconds)];
}

function describeYourAnswer({ t, tCount }, game, { ply, reason }) {
  if (reason.kind.startsWith("misses") || reason.kind === "notAMistake" || !reason.reply) return [];
  const answer = game.moves[ply + 1];
  if (!answer) return game.result === "won" ? [t("theyResigned")] : [];
  if (answer.uci !== reason.replyUci) return [t("youPlayed", { move: answer.san })];
  const found =
    reason.kind === "better" || THEIRS_TOLD_BY_YOUR_ANSWER.includes(reason.kind) ? [] : [t("foundItUntimed")];
  return answer.spent === null ? found : [...found, tCount("foundIt", Math.max(1, round(answer.spent)))];
}

function describeTheirMove(text, game, { chances, story, level }, moment) {
  const later = chances.slice(moment.ply + 2);
  const held =
    !isPlain(level) && later.length > 1 && later.every((chance) => chance >= CONTROL) && story.kind !== "comeback";
  const low = held ? [text.t("neverBelow", { low: Math.floor(Math.min(...later)) })] : [];
  return [...describeYourAnswer(text, game, moment), ...low];
}

const describeTimeLeft = ({ t, tCount }, key, seconds) =>
  seconds < 1 ? t(`${key}Less`) : tCount(key, Math.floor(seconds));

function describeLostOnTime(text, game, { chances }) {
  const { t } = text;
  const number = moveNumber(game.moves.length);
  const material = settledMaterial(game).at(-1);
  const sentences = [material > 0 ? t("ranOutAhead", { material, number }) : t("ranOutOn", { number })];
  if (hasClocks(game)) {
    sentences.push(describeTimeLeft(text, "theyHad", lastClock(game, false)));
    const thinks = game.moves
      .filter(({ mine }) => mine)
      .toSorted((a, b) => b.spent - a.spent)
      .slice(0, 3)
      .toSorted((a, b) => a.ply - b.ply);
    sentences.push(
      t("threeThinks", {
        seconds: round(thinks.reduce((total, { spent }) => total + spent, 0)),
        initial: game.initial,
        moves: thinks.map(({ ply }) => moveName(game, ply)).join(", "),
      }),
    );
  }
  return {
    heading: t("yourClock"),
    swing: t("ranOut", { chance: round(chances.at(-1)) }),
    isGood: false,
    sentences,
  };
}

function describeWonOnTime(text, game, { chances }) {
  const { t } = text;
  return {
    heading: t("theirClock"),
    swing: t("ranOut", { chance: round(chances.at(-1)) }),
    isGood: true,
    sentences: [
      t("theyRanOutOn", { number: moveNumber(game.moves.length) }),
      ...(hasClocks(game) ? [describeTimeLeft(text, "youHad", lastClock(game, true))] : []),
    ],
  };
}

function describeResignation({ t }, game, { chances }) {
  const chance = round(chances.at(-1));
  return {
    heading: t("positionOnMove", { number: moveNumber(game.moves.length) }),
    swing: `${chance}%`,
    isGood: false,
    sentences: [
      hasClocks(game)
        ? t("resignedAtClock", { chance, left: formatClock(lastClock(game, true)) })
        : t("resignedAt", { chance }),
    ],
  };
}

function describeGift({ t }, game, { chances }) {
  const number = moveNumber(game.moves.length);
  const chance = round(chances.at(-1));
  return {
    heading: t("positionOnMove", { number }),
    swing: `${chance}%`,
    isGood: false,
    sentences: [t("gaveUpAt", { chance, number })],
  };
}

function describeWinningDraw(text, game, { chances, accuracy }) {
  const { t } = text;
  const number = moveNumber(game.moves.length);
  const chance = round(chances.at(-1));
  return {
    heading: t("positionOnMove", { number }),
    swing: `${chance}%`,
    isGood: true,
    sentences: [t("drawnAt", { chance, number }), describeAccuracies(text, accuracy)],
  };
}

function describeSlide(text, game, { chances, accuracy }) {
  const { t } = text;
  const start = Math.max(
    0,
    chances.findLastIndex((chance) => chance >= LEVEL),
  );
  const lost = chances.findIndex((chance, ply) => ply > start && chance <= LOST);
  const end = lost < 0 ? chances.length - 1 : lost;
  const middle = round((start + end) / 2);
  const moveAt = (ply) => moveNumber(Math.max(0, ply - 1));
  return {
    heading: t("slipped"),
    swing: "",
    isGood: false,
    sentences: [
      t("slippedText", {
        first: round(chances[start]),
        firstMove: moveAt(start),
        second: round(chances[middle]),
        secondMove: moveAt(middle),
        third: round(chances[end]),
        thirdMove: moveAt(end),
      }),
      describeAccuracies(text, accuracy),
    ],
  };
}

function describeEvenDraw(text, game, { chances, accuracy }) {
  const { t } = text;
  return {
    heading: t("nobodyBroke"),
    swing: "",
    isGood: true,
    sentences: [
      t("evenText", { peak: round(Math.max(...chances)), low: round(Math.min(...chances)) }),
      describeAccuracies(text, accuracy),
    ],
  };
}

function describeNoMoment(text, { accuracy }) {
  return {
    heading: text.t("noSingleMoment"),
    swing: "",
    isGood: true,
    sentences: [describeAccuracies(text, accuracy)],
  };
}

const describeAccuracies = ({ t }, { you, opponent }) => t("accuracies", { yours: you, theirs: opponent });

const ADVICE = {
  pieceMovedIntoDanger: "danger",
  pieceLeft: "danger",
  ignoredThreat: "threat",
  ignoredMaterialThreat: "threat",
  ignoredMateThreat: "threat",
  missesPiece: "free",
  losesMaterial: "captures",
  trapped: "captures",
  allowsSacrifice: "captures",
  allowsMate: "checks",
  kingAttack: "king",
  perpetualCheck: "king",
  missesMate: "mate",
  fork: "fork",
  missesMaterial: "ownCaptures",
  missesSacrifice: "ownCaptures",
};
const STORY_ADVICE = {
  outOfTimeAhead: "clock",
  savedByClock: "theirClock",
  resignedEven: "resign",
  outplayed: "outplayed",
};
const QUICK_MOVE_SECONDS = 5;
const TIME_TO_THINK = 60;
const REAL_SLIP = 10;

export function slipBehindSuccess(game, { story, moments }) {
  const isYourStory = moments.some(({ isTurn, mine }) => isTurn && mine);
  if (game.result === "lost" || STORY_ADVICE[story.kind] || isYourStory) return null;
  const slips = moments.filter(
    ({ mine, isTurn, reason, before, after }) =>
      mine && !isTurn && reason.kind !== "notAMistake" && before - after >= REAL_SLIP,
  );
  return slips.toSorted((a, b) => b.before - b.after - (a.before - a.after))[0] ?? null;
}

function describeHabit({ t, tCount }, game, { ply, reason }) {
  if (reason.kind === "stalemate") return t("next_stalemate");
  if (ADVICE[reason.kind]) return t(`next_${ADVICE[reason.kind]}`);
  const { spent, clock } = game.moves[ply];
  if (spent === null || spent > QUICK_MOVE_SECONDS || clock < TIME_TO_THINK) return t("next_compare");
  return tCount("next_slowDown", Math.max(1, round(spent)), { left: formatClock(clock) });
}

export function describeAdvice(text, game, analysis) {
  const { t } = text;
  const { story, moments } = analysis;
  if (STORY_ADVICE[story.kind]) return t(`next_${STORY_ADVICE[story.kind]}`);
  const turn = moments.find(({ isTurn }) => isTurn);
  if (turn?.mine) return describeHabit(text, game, turn);
  const slip = slipBehindSuccess(game, analysis);
  if (slip) {
    const isSaved = game.result === "drew";
    const opening = t(isSaved ? "next_beforeSaved" : "next_gotAway", { move: moveName(game, slip.ply) });
    return `${opening} ${describeHabit(text, game, slip)}`;
  }
  if (!turn) return t(game.result === "lost" ? "next_outplayed" : "next_nothing");
  if (game.result === "drew") return t("next_savedDraw");
  if (story.kind === "comeback") return t("next_comeback");
  return t(turn.reason.kind === "fork" && isFound(game, turn) ? "next_spotted" : "next_control");
}

export function describeOpening({ t }, { moves }, { chances }) {
  if (moves.length < SHORTEST_WITH_OPENING) return null;
  const chance = chances[OPENING_PLIES];
  if (chance >= 70) return t("openingWellAhead");
  if (chance >= 57) return t("openingAhead");
  if (chance > 43) return t("openingLevel");
  return t(chance > 30 ? "openingBehind" : "openingWellBehind");
}

export function describeClock({ t }, game) {
  if (!hasClocks(game)) return null;
  const total = (mine) => game.moves.filter((move) => move.mine === mine).reduce((sum, { spent }) => sum + spent, 0);
  return t("clockText", { yours: formatClock(total(true)), theirs: formatClock(total(false)) });
}
