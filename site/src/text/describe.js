import { moveNumber, notation } from "@insights/board.js";
import { formatClock } from "@insights/clocks.js";
import { isObvious } from "@insights/best-move.js";
import { hasClocks, isMine, lastClock, settledMaterial } from "@insights/game.js";
import { LEVELS } from "@insights/story.js";
import { adviceOf, storyAdviceOf } from "../game/advice.js";
import {
  howItTurned,
  isFair,
  isFound,
  isWinningDraw,
  missesSomething,
  slipBehindSuccess,
  turnOf,
} from "../game/moments.js";
import { verdictOf } from "../game/played-move.js";
import { REASONS } from "../game/reasons.js";
import { keepWhole, sentenceCase } from "./index.js";

const OPENING_PLIES = 20;
const SHORTEST_WITH_OPENING = 26;
const LONG_THINK_SHARE = 0.1;
const CONTROL = 58;
const LEVEL = 45;
const LOST = 10;
const LATEST_SAME_MOVE = 8;
const PARTS_OF_A_MINUTE = { 15: "¼", 30: "½", 45: "¾", 90: "1½" };

const formatMinutes = (seconds) => {
  if (PARTS_OF_A_MINUTE[seconds]) return PARTS_OF_A_MINUTE[seconds];
  return seconds % 60 === 0 ? seconds / 60 : formatClock(seconds);
};
export const formatTimeControl = ({ initial, increment }) => `${formatMinutes(initial)}+${increment}`;
export const siteName = (site) => (site === "lichess" ? "Lichess" : "Chess.com");
export const nameMove = (ply, san) => keepWhole(notation(ply, san));
export const moveName = (game, ply) => nameMove(ply, game.moves[ply].san);
const round = Math.round;
const isPlain = (level) => level === LEVELS.plain;

const NAMED_ENDINGS = ["checkmate", "resignation", "time"];
const GOOD_TOO = 5;
const ADVICE_AFTER_A_WINNING_DRAW = {
  repetition: "next_repeated",
  agreement: "next_stillWinning",
  time: "next_clock",
};

export function describeOutcome({ t, has }, game) {
  const key = `outcome_${game.result}_${game.ending}`;
  return t(has(key) ? key : `outcome_${game.result}_any`, { as: t(`as_${game.side}`) });
}

export const describeResult = ({ t }, { result, ending }) =>
  t(NAMED_ENDINGS.includes(ending) && result !== "drew" ? `row_${result}_${ending}` : result);

export function describeOpponent({ t }, { players: { opponent } }) {
  const { name, rating } = opponent;
  if (!name) return t("againstAnonymous");
  return t("against", { opponent: `${name}${rating ? ` (${rating})` : ""}` });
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

const isTakenBack = ({ moves }, { ply, reason: { replyUci } }) =>
  moves[ply].san.includes("x") && replyUci.slice(2, 4) === moves[ply].uci.slice(2, 4);

const kindToTell = ({ mine, reason: { kind } }) => (!mine && REASONS[kind].isOnlyForYou ? "better" : kind);

export function describeReason(
  text,
  game,
  moment,
  level,
  { isRevealed = false, isAboutBest = false, isTry = false } = {},
) {
  const { ply, mine, reason } = moment;
  const kind = kindToTell(moment);
  const { t, has, language } = text;
  const move = moveName(game, ply);
  const params = {
    ...reason,
    move,
    best: reason.best && nameMove(ply, reason.best),
    reply: reason.reply && nameMove(ply + 1, reason.reply),
    ...("gain" in reason && {
      trade: reason.gain ? language.trade(reason, { isPlain: isPlain(level) }) : t("material"),
    }),
    ...(reason.within && { within: language.within(reason.within) }),
    ...(reason.targets && { targets: language.targets(reason.targets, mine) }),
    ...(reason.moves && { movesCount: language.countMoves(reason.moves) }),
    ...(reason.kind === "pieceMovedIntoDanger" && { square: game.moves[ply].uci.slice(2, 4) }),
  };
  const suffix =
    (reason.moves === 1 && "_now") ||
    (kind === "better" && (!reason.reply || isTakenBack(game, moment)) && "_noReply") ||
    (kind === "stalemate" && game.ending !== "stalemate" && "_drawn") ||
    (kind === "better" && isFound(game, moment) && "_found") ||
    (kind === "better" && reason.target && (mine || isRevealed) && "_target") ||
    "";
  const owner = mine ? "why" : "their";
  const plainKey = `${mine ? "plain" : "plainTheir"}_${kind}${suffix}`;
  const teaser = `${mine ? "tease" : "teaseTheir"}_${kind}${suffix}`;
  const isHidden = !isRevealed && !isFound(game, moment) && has(teaser);
  const gain = `gains_${kind}`;
  const tried = `${mine ? "whatIf" : "whatIfTheir"}_${kind}`;
  if (isTry && has(tried)) return t(tried, params);
  if (!isTry && isPlain(level) && has(plainKey)) return t(plainKey, params);
  if (isAboutBest && has(gain)) return t(gain, params);
  return t(isHidden ? teaser : `${owner}_${kind}${suffix}`, params);
}

export function describeMoment(text, game, analysis, moment, { isRevealed = false } = {}) {
  const { t } = text;
  const { level, hook } = analysis;
  if (hook?.ply === moment.ply && hook.kind === "missedMate") return [t("mateHere")];
  if (hook?.ply === moment.ply && hook.kind === "theyMissedMate") return [t("mateMissed")];
  const isAboutTaking = moment.isOnCard && hook?.ply === moment.ply && Boolean(hook.capture);
  return [
    describeReason(text, game, moment, level, { isRevealed }),
    ...(isAboutTaking && isRevealed ? describeCapture(text, hook, moment, level) : []),
    ...(moment.isOnCard && moment.mine && !isAboutTaking ? describeYourMove(text, game, moment, { isRevealed }) : []),
    ...(moment.mine || isAboutTaking ? [] : describeYourAnswer(text, game, analysis, moment)),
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

function wordFor(chance) {
  if (chance >= 70) return "winning";
  if (chance >= 60) return "better";
  if (chance > 40) return "even";
  return chance > 30 ? "worse" : "losing";
}

export const describeChance = ({ t }, chance) => t(wordFor(chance));

export function describeSwing(text, { before, after }, level) {
  const { t } = text;
  if (!isPlain(level)) return t("swing", { before: round(before), after: round(after) });
  const [was, is] = [before, after].map((chance) => describeChance(text, chance));
  return was === is ? "" : sentenceCase(t("plainSwing", { before: was, after: is }));
}

export function describeDecision(text, game, analysis, { isRevealed = false } = {}) {
  const { story } = analysis;
  const special = SPECIAL_DECISIONS[story.kind] ?? SPECIAL_DECISIONS[story.headline?.kind];
  if (special) return special(text, game, analysis);
  if (story.best) return describeBestMove(text, game, analysis, turnOf(analysis));
  if (story.turn === null) return describeNoMoment(text, analysis);
  return describeTurn(text, game, analysis, isRevealed);
}

const SPECIAL_DECISIONS = {
  outOfTimeAhead: describeLostOnTime,
  savedByClock: describeWonOnTime,
  resignedEven: describeResignation,
  resignedNoTime: describeResignation,
  outplayed: describeSlide,
  evenDraw: describeEvenDraw,
  theyGaveUp: describeGift,
  theyResignedEven: describeGift,
  wonBehind: describeUnexplained,
  wonLevel: describeUnexplained,
  lostUnexplained: describeUnexplained,
  winningDraw: describeWinningDraw,
};

const plyOfAnswer = (game, ply) => Math.min(ply + 1, game.moves.length - 1);

function describeTurn(text, game, analysis, isRevealed) {
  const { t } = text;
  const { story, level, moments } = analysis;
  const moment = moments.find(({ isTurn }) => isTurn);
  const answer = isAnswered(game, moment) ? judgeAnswer(analysis, moment) : null;
  const isTaken = isFound(game, moment) || answer === "youPlayedWell";
  const isObviousAnswer = isTaken && isObvious(game, story.turn + 1);
  const isNearlyTaken = !isTaken && answer === "youPlayedNearly";
  const isChance = game.result === "won" && story.kind !== "comeback" && !isObviousAnswer && !isNearlyTaken;
  const number = moveNumber(isChance ? plyOfAnswer(game, story.turn) : story.turn);
  const heading = !isChance ? howItTurned(game, analysis, moment) : isTaken ? "chanceTaken" : "yourChance";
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

export function describeBestMove(text, game, { story, level, chances }, moment) {
  const { t, tCount } = text;
  const { san, spent } = game.moves[moment.ply + 1];
  const isMate = san.endsWith("#");
  return {
    heading: t("yourBestMove", { move: moveName(game, moment.ply + 1) }),
    verdict: "good",
    swing: isPlain(level) ? "" : t("accuracy", { accuracy: round(chances[moment.ply + 2]) }),
    isGood: true,
    sentences: [
      describeReason(text, game, moment, level, { isRevealed: true }),
      !isMate && (isPlain(level) ? t("anyOtherPlain") : t("anyOther", { other: round(story.best.other) })),
      spent !== null && tCount("foundIt", Math.max(1, round(spent))),
    ].filter(Boolean),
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

function judgeAnswer({ chances }, { ply, before, after }) {
  const left = chances[ply + 2];
  if (after - left < GOOD_TOO) return "youPlayedWell";
  const isSlip = verdictOf({ mine: true, before: after, after: left }) === "slip";
  const keptMost = left - before > after - left;
  return !isSlip && keptMost ? "youPlayedNearly" : null;
}

function describeAnswer(text, analysis, moment, move) {
  const { t } = text;
  const left = analysis.chances[moment.ply + 2];
  const praise = judgeAnswer(analysis, moment);
  if (praise) return t(praise, { move });
  return isPlain(analysis.level)
    ? t("youPlayed_plain", { move, stood: t(`stood_${wordFor(left)}`) })
    : t("youPlayed", { move, after: round(left) });
}

const isAnswered = ({ moves }, { ply }) => ply + 1 < moves.length;

function describeYourAnswer(text, game, analysis, moment) {
  const { t, tCount } = text;
  const { ply, reason } = moment;
  if (missesSomething(moment) || isFair(moment) || !reason.reply) return [];
  const answer = game.moves[ply + 1];
  if (!answer) return game.result === "won" && game.ending === "resignation" ? [t("theyResigned")] : [];
  if (answer.uci !== reason.replyUci) return [describeAnswer(text, analysis, moment, answer.san)];
  if (isObvious(game, ply + 1)) return [];
  const found = kindToTell(moment) === "better" ? [] : [t("foundItUntimed")];
  return answer.spent === null ? found : [...found, tCount("foundIt", Math.max(1, round(answer.spent)))];
}

function describeTheirMove(text, game, analysis, moment) {
  const { chances, story, level } = analysis;
  const later = chances.slice(moment.ply + 2);
  const held =
    !isPlain(level) && later.length > 1 && later.every((chance) => chance >= CONTROL) && story.kind !== "comeback";
  const low = held ? [text.t("neverBelow", { low: Math.floor(Math.min(...later)) })] : [];
  return [...describeYourAnswer(text, game, analysis, moment), ...low];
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
        spent: formatClock(round(thinks.reduce((total, { spent }) => total + spent, 0))),
        initial: formatClock(game.initial),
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

function describeUnexplained({ t }, game, { chances }) {
  const number = moveNumber(game.moves.length);
  const chance = round(chances.at(-1));
  return {
    heading: t("positionOnMove", { number }),
    swing: `${chance}%`,
    isGood: game.result === "won",
    sentences: [
      t("endedAt", { chance, number }),
      ...(game.ending === "unknown" ? [t("endingNotRecorded", { site: siteName(game.site) })] : []),
    ],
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

export const describeLevel = ({ t }, { avoiding = null }) =>
  avoiding === null ? [] : [t("levelFew", { count: avoiding })];

const QUICK_MOVE_SECONDS = 5;
const TIME_TO_THINK = 60;

const describeHabit = (text, game, moment, options) =>
  [nameHabit(text, game, moment, options), ...describeLevel(text, moment)].join(" ");

function nameHabit({ t, tCount }, game, moment, { isNamed = false } = {}) {
  const advice = adviceOf(game, moment);
  if (advice) return t(`next_${advice}`);
  const { spent, clock } = game.moves[moment.ply];
  if (spent === null || spent > QUICK_MOVE_SECONDS || clock < TIME_TO_THINK) return t("next_compare");
  return tCount(isNamed ? "next_slowDown" : "next_slowDownOn", Math.max(1, round(spent)), {
    move: moveName(game, moment.ply),
    left: formatClock(clock),
  });
}

export function describeAdvice(text, game, analysis) {
  const { t } = text;
  const { story, moments } = analysis;
  const storyAdvice = storyAdviceOf(analysis);
  if (storyAdvice) return t(`next_${storyAdvice}`);
  const turn = moments.find(({ isTurn }) => isTurn);
  if (turn?.mine) return describeHabit(text, game, turn);
  const slip = slipBehindSuccess(game, analysis);
  if (slip) {
    const isSaved = game.result === "drew";
    const opening = t(isSaved ? "next_beforeSaved" : "next_gotAway", { move: moveName(game, slip.ply) });
    return `${opening} ${describeHabit(text, game, slip, { isNamed: true })}`;
  }
  if (story.kind === "comeback") return t("next_comeback");
  if (story.kind === "savedDraw" || (turn && game.result === "drew")) return t("next_savedDraw");
  if (isWinningDraw(analysis)) return t(ADVICE_AFTER_A_WINNING_DRAW[game.ending] ?? "next_winSooner");
  if (!turn && story.kind === "winNotTaken") return t("next_slippedAway");
  if (!turn) return t(game.result === "lost" ? "next_outplayed" : "next_nothing");
  return t(turn.reason.kind === "fork" && isFound(game, turn) ? "next_spotted" : "next_control");
}

export function describeOpening({ t }, { moves }, { chances }) {
  if (moves.length < SHORTEST_WITH_OPENING) return null;
  const chance = chances[OPENING_PLIES];
  if (chance >= 70) return t("openingWellAhead");
  if (chance >= 60) return t("openingAhead");
  if (chance > 40) return t("openingLevel");
  return t(chance > 30 ? "openingBehind" : "openingWellBehind");
}
