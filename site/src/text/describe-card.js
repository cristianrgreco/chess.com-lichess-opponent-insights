import { Chess } from "chess.js";
import { moveNumber } from "@insights/board.js";
import {
  answerOf,
  answerPlyOf,
  isBestMove,
  isFair,
  isFound,
  isPlain,
  isYourFind,
  missesSomething,
  toneOf,
  turnOf,
} from "../game/moments.js";
import { expectedMove, hasBetterMove, isPlayedOut, isSolved } from "../game/puzzle.js";
import { verdictOf } from "../game/played-move.js";
import { REASONS } from "../game/reasons.js";
import { branchOf, isAboutTheTry, triedShown } from "../game/what-if.js";
import {
  describeBestMove,
  describeDecision,
  describeMoment,
  describeReason,
  describeChance,
  describeLevel,
  describeSwing,
  formatMoves,
  moveName,
  nameMove,
} from "./describe.js";
import { sentenceCase } from "./index.js";

export function describeCard(text, game, analysis, options) {
  const { view, moment, quiz, reply, isRevealed, objection = null, canContinue = false } = options;
  const { isElsewhere = false, onward = null, failure = null } = options;
  const back = describeWayBack(text, game, moment);
  if (failure) return { ...describeFailure(text, failure), link: back };
  const whatIf = objection && {
    action: "showWhatIf",
    label: text.t("whatIf", { move: nameMove(objection.start + 1, objection.tempting.san) }),
  };
  if (view.mode === "line") {
    const { line, tried } = view;
    const lineCard = { ...describeLine(text, game, analysis, line, moment, tried), link: back };
    const card = withButton(tried ? withWayToTheBetterMove(text, lineCard, line, tried) : lineCard, whatIf);
    return line.kind === "reply" ? card : withButton(card, onward);
  }
  if (view.mode === "try") {
    const quizCard = { ...describeQuiz(text, game, analysis, view), link: back };
    const next = canContinue && nextMovesButton(text, view);
    const others = withButton(withButton(withoutTakingBack(quizCard, view), whatIf), next);
    const card = withButton(others, betterMoveButton(text, view));
    if (!onward || !isSolved(view)) return card;
    return withButton({ ...card, buttons: card.buttons.map((button) => ({ ...button, isMain: false })) }, onward);
  }
  if (view.mode === "whatIf") return describeWhatIf(text, game, analysis, view);
  if (options.isOrdinary) {
    const played = describePlayed(text, game, analysis, options.played);
    return {
      ...played,
      buttons: played.buttons ?? (moment ? momentButtons(text, game, moment, null, null) : []),
      link: { ...describeWayBack(text, game, options.turn), action: "backToMain" },
    };
  }
  const toTheStory = turnOf(analysis) ? null : { action: "backToMain", label: text.t("backToGame") };
  if (view.isStepped && !isElsewhere && moment && isYourFind(game, moment)) {
    return { ...describeSlip(text, game, analysis, moment), buttons: [], link: moment.isTurn ? null : toTheStory };
  }
  const buttons = momentButtons(text, game, moment, quiz, reply);
  const wayBack = isElsewhere ? back : null;
  if (view.selected === null) {
    return { ...describeDecision(text, game, analysis, { isRevealed }), buttons, link: wayBack };
  }
  const isMate = describeMoment(text, game, analysis, moment)[0] === text.t("mateHere");
  const isYours = isYourFind(game, moment);
  return {
    heading: moveName(game, isYours ? moment.ply + 1 : moment.ply),
    verdict: isYours ? "good" : null,
    swing: isMate || isYours || isFair(moment) ? "" : describeSwing(text, moment, analysis.level),
    isGood: toneOf(moment) === "good",
    sentences: [...describeMoment(text, game, analysis, moment, { isRevealed }), ...describeLevel(text, view)],
    buttons: buttons.filter(({ action }) => action !== "showReply"),
    link: wayBack ?? toTheStory,
  };
}

function describePlayed(text, game, analysis, played) {
  const { t } = text;
  const { ply, mine, problem } = played;
  const move = moveName(game, ply);
  const found = analysis.moments.find((moment) => moment.ply === ply - 1 && isFound(game, moment));
  if (found && isBestMove(analysis, found)) return describeBestMove(text, game, analysis, found);
  if (found) {
    const sentences = describeMoment(text, game, analysis, found, { isRevealed: true });
    return { heading: move, verdict: mine ? "good" : null, sentences };
  }
  if (game.moves[ply].san.endsWith("#")) {
    return { heading: t("played_mate", { move }), verdict: mine ? "good" : null, sentences: [] };
  }
  const verdict = verdictOf(played);
  if (verdict === "ordinary") return describeOrdinary(text, move, played);
  if (problem) return describeFailure(text, { action: "explainAgain", problem });
  return verdict === "slip" && played.reason && !isFair(played)
    ? describeSlip(text, game, analysis, played)
    : { heading: move, ...describeSmallLoss(text, analysis, played, verdict) };
}

const describeOrdinary = ({ t }, heading, { ply, met }) =>
  met
    ? { heading, verdict: "good", sentences: [t("playedMet", { threat: nameMove(ply + 1, met) })] }
    : { heading, sentences: [] };

function describeSmallLoss(text, analysis, { ply, reason, isEnginesChoice, before, after }, verdict) {
  const { t } = text;
  const isMentioned = verdict === "slip" || !isPlain(analysis);
  const swing = isMentioned ? describeSwing(text, { before, after }, analysis.level) : "";
  if (!reason) return { swing, isGood: null, sentences: [t("checkingOtherMoves")] };
  if (isEnginesChoice) return { swing, isGood: null, sentences: [t("whatIfBest")] };
  return {
    swing,
    isGood: null,
    sentences: reason.best ? [t("playedBetter", { best: nameMove(ply, reason.best) })] : [],
  };
}

function describeSlip(text, game, analysis, played) {
  const { t } = text;
  const { ply, mine, reason } = played;
  const isVague = reason.kind === "better" || REASONS[reason.kind].isOnlyForYou;
  const isAboutTheAnswer = !mine && isVague && reason.reply;
  return {
    heading: t(mine ? "played_slip" : "theyPlayed_slip", { move: moveName(game, ply) }),
    verdict: mine ? "bad" : null,
    swing: describeSwing(text, played, analysis.level),
    isGood: !mine,
    sentences: [
      isAboutTheAnswer
        ? t("playedAnswer", { reply: nameMove(ply + 1, reason.reply) })
        : describeReason(text, game, played, analysis.level, { isRevealed: true }),
    ],
  };
}

function describeWhatIf(text, game, analysis, view) {
  const { t } = text;
  const { move, ply, answer } = triedShown(view);
  const name = nameMove(ply, move.san);
  if (!answer) return { heading: t("afterMove", { move: name }), sentences: [], buttons: [] };
  const { status, moment, problem, following } = answer;
  if (status === "checking")
    return { heading: t("thinking", { move: name }), isWaiting: true, sentences: [], buttons: [] };
  if (status === "failed") return describeFailure(text, { action: "askAgain", problem });
  const isLast = move === view.tried.at(-1);
  const canPlay = isLast && !view.isPlayed && following.length > 0;
  return {
    heading: t("whatIf", { move: name }),
    ...describeTriedSwing(text, analysis, moment),
    sentences:
      isLast && view.isPlayed
        ? [
            t("whatIfLine_played", {
              moves: formatMoves(
                ply + 1,
                following.map(({ san }) => san),
              ),
            }),
          ]
        : explainWhatIf(text, game, analysis, view),
    buttons: canPlay ? [{ action: "playOn", label: t("whatIfNext"), isMain: true }] : [],
  };
}

function describeTriedSwing(text, analysis, moment) {
  const swing = isFair(moment) ? "" : describeSwing(text, moment, analysis.level);
  if (swing) return { swing, isGood: toneOf(moment) === "good" };
  const now = isPlain(analysis)
    ? sentenceCase(describeChance(text, moment.after))
    : text.t("accuracy", { accuracy: Math.round(moment.after) });
  return { swing: now, isGood: null };
}

function explainWhatIf(text, game, analysis, view) {
  const { t } = text;
  const { ply, answer } = triedShown(view);
  const { moment, following } = answer;
  if (following.length === 0) return [t("endsGame")];
  if (isAboutTheTry(moment)) {
    return [describeReason(text, branchOf(game, view), moment, analysis.level, { isRevealed: true, isTry: true })];
  }
  return [
    ...(moment.isEnginesChoice ? [t("whatIfBest")] : []),
    t(moment.mine ? "whatIfAnswer" : "whatIfYourAnswer", { reply: nameMove(ply + 1, following[0].san) }),
  ];
}

export function describeOnward({ t }, insight, next) {
  if (insight) {
    const label = t("nextInsight", { number: moveNumber(insight.ply) });
    return { action: "nextInsight", label, isMain: true, isOnward: true };
  }
  return next && { action: "nextGame", label: t("nextGame"), isMain: true, isOnward: true };
}

const describeWayBack = ({ t }, game, moment) => ({
  action: "backToMoment",
  label: moment ? t("backTo", { move: moveName(game, moment.ply) }) : t("backToGame"),
});

const withoutTakingBack = (card, view) =>
  isSolved(view) ? { ...card, buttons: card.buttons.filter(({ action }) => action !== "takeBack") } : card;

const betterMoveButton = ({ t }, view) => hasBetterMove(view) && { action: "showBest", label: t("showBetter") };
const nextMovesButton = ({ t }, { attempt }) => ({
  action: "showNext",
  label: t("showNext", { move: attempt.move.san }),
});

function withWayToTheBetterMove(text, card, line, tried) {
  if (!hasBetterMove(tried)) return card;
  if (line.kind === "next") return withButton(card, betterMoveButton(text, tried));
  return { ...card, link: { action: "backToYourMove", label: text.t("backTo", { move: nameTried(tried) }) } };
}

const nameTried = ({ quiz, step, attempt }) => nameMove(quiz.ply + step * 2, attempt.move.san);

const withButton = (card, button) => (button ? { ...card, buttons: [button, ...card.buttons] } : card);

function answerLabel(game, moment) {
  if (!moment || moment.mine) return "showBetter";
  return isFound(game, moment) ? "showWhy" : "showMove";
}

function momentButtons({ t }, game, moment, quiz, reply) {
  const hasAnswer = (moment ? !isFair(moment) && answerOf(moment).length > 0 : quiz) && !quiz?.isMate;
  return [
    hasAnswer && {
      action: "showBest",
      label: t(answerLabel(game, moment)),
      isMain: true,
    },
    quiz && { action: "startQuiz", label: quizLabel(t, quiz), isMain: !hasAnswer },
    reply && { action: "showReply", label: t("showReply") },
  ].filter(Boolean);
}

function quizLabel(t, { isMate, isSafeMove }) {
  if (isMate) return t("findMate");
  return t(isSafeMove ? "findSafe" : "tryYourself");
}

export function describeLine(text, game, analysis, line, moment, tried = null) {
  const { t } = text;
  const sans = line.moves.map(({ san }) => san);
  const moves = formatMoves(line.start, sans);
  const suffix = isPlain(analysis) ? "_plain" : "";
  if (line.kind === "whatIf") {
    const [, tempting, answer] = line.moves;
    return {
      heading: t("whatIf", { move: nameMove(line.start + 1, tempting.san) }),
      sentences: [
        t(`whatIfLine${suffix}`, {
          answer: nameMove(line.start + 2, answer.san),
          moves,
          chance: Math.round(line.chance),
        }),
      ],
      buttons: [],
    };
  }
  const chance = Math.round(line.chance);
  const best = nameMove(line.start, sans[0]);
  if (line.kind === "next") {
    const [, ...following] = sans;
    return {
      heading: t("afterMove", { move: best }),
      sentences: [t(`replyLine${suffix}`, { moves: formatMoves(line.start + 1, following), chance })],
      buttons: [],
    };
  }
  if (line.kind === "reply") {
    return {
      heading: t("afterMove", { move: moveName(game, line.start - 1) }),
      sentences: [t(`replyLine${suffix}`, { moves, chance })],
      buttons: [],
    };
  }
  const isFromTheStart = moment && line.start === answerPlyOf(moment);
  if (tried) {
    const isAboutBest = isFromTheStart && (!moment.mine || missesSomething(moment));
    return {
      heading: t("isBetter", { best }),
      sentences: [
        isAboutBest && describeReason(text, game, moment, analysis.level, { isRevealed: true, isAboutBest }),
        compareWithTried(text, analysis, { best, moves, chance: line.chance }, tried),
      ].filter(Boolean),
      buttons: [],
    };
  }
  const isPlayed = game.moves[line.start]?.san === sans[0];
  return {
    heading: best,
    sentences: [
      isFromTheStart && describeReason(text, game, moment, analysis.level, { isRevealed: true }),
      !(isPlain(analysis) && isPlayed) && t(`bestLine${suffix}`, { best, moves, chance }),
    ].filter(Boolean),
    buttons: [],
  };
}

function compareWithTried(text, analysis, { best, moves, chance }, tried) {
  const { t } = text;
  const yours = nameTried(tried);
  if (!isPlain(analysis)) {
    return t("betterLine", { moves, chance: Math.round(chance), yours, other: Math.round(tried.attempt.chance) });
  }
  const [withBest, withYours] = [chance, tried.attempt.chance].map((value) => describeChance(text, value));
  const isAlike = withBest === withYours;
  return t(isAlike ? "betterLine_plain_alike" : "betterLine_plain", {
    best,
    yours,
    chance: withBest,
    other: withYours,
  });
}

function describeAnswer(text, game, analysis, view) {
  const { quiz, step } = view;
  const answer = text.t("itWas", { move: expectedMove(view) });
  const moment = analysis.moments.find(
    ({ ply, mine }) => ply === (quiz.isReply ? quiz.ply - 1 : quiz.ply) && mine === !quiz.isReply,
  );
  return step === 0 && moment && !quiz.isMate
    ? [answer, describeReason(text, game, moment, analysis.level, { isRevealed: true })]
    : [answer];
}

function describeTask({ t, language }, { quiz, step, answer }) {
  const total = (quiz.line.length + 1) / 2;
  if (answer) return [t("nextPrompt", { reply: answer.san, number: step + 1, total })];
  const side = t(quiz.ply % 2 === 0 ? "white" : "black");
  const key = quiz.isMate ? "matePrompt" : "tryPrompt";
  const prompt = t(key, { number: moveNumber(quiz.ply), side, move: quiz.played });
  return total > 1 ? [prompt, t("linePrompt", { movesCount: language.countMoves(total) })] : [prompt];
}

export function describePrompt({ t }, { quiz }) {
  const side = t(quiz.ply % 2 === 0 ? "white" : "black");
  return { key: quiz.ply, title: t("sideToPlay", { side }), text: t(quiz.isMate ? "findMate" : "findBest") };
}

const describeFailure = ({ t }, { action, problem }) => ({
  heading: t(`problem_${problem}`),
  sentences: [t(`problem_${problem}Why`)],
  buttons: problem === "download" ? [{ action, label: t("tryRequestAgain"), isMain: true }] : [],
});

function describeQuiz(text, game, analysis, view) {
  const { t } = text;
  const { quiz, step, attempt, isShown } = view;
  if (!attempt) {
    const canShow = expectedMove(view) !== null && !isShown;
    return {
      heading: t(quiz.isMate ? "findMate" : step > 0 ? "whatNext" : "whatWouldYouPlay"),
      swing: t("yourTurn"),
      isGood: true,
      sentences: isShown ? describeAnswer(text, game, analysis, view) : describeTask(text, view),
      buttons: canShow ? [{ action: "showAnswer", label: t("showMe") }] : [],
    };
  }
  const { move, status, problem } = attempt;
  if (status === "checking")
    return { heading: t("thinking", { move: move.san }), isWaiting: true, sentences: [], buttons: [] };
  if (status === "failed") return describeFailure(text, { action: "checkAgain", problem });
  if (attempt.isOnLine && !isPlayedOut(view)) {
    return {
      heading: t("works", { move: move.san }),
      isGood: true,
      verdict: "good",
      sentences: [t("theyAnswer", { reply: attempt.reply })],
      buttons: [],
    };
  }
  if (attempt.isOnLine) {
    const isLine = quiz.line.length > 1;
    return {
      heading: isLine ? t("playedOut") : t("works", { move: move.san }),
      isGood: true,
      verdict: "good",
      sentences: [describeWin(text, analysis, view)],
      buttons: [{ action: "startAgain", label: t("startAgain") }],
    };
  }
  const takeBack = { action: "takeBack", label: t("takeBack"), isMain: !attempt.isGood };
  return {
    ...describeVerdict(text, analysis, view),
    verdict: attempt.isGood ? "good" : "bad",
    buttons: [takeBack],
  };
}

const nextPuzzle = (t, isLast) => ({
  action: "next",
  label: t(isLast ? "practiceFinish" : "practiceNext"),
  isMain: true,
  isOnward: !isLast,
});

export function describePracticeCard(text, game, analysis, options) {
  const { view, moment, isDone, isLast, canContinue = false, failure = null } = options;
  const { t } = text;
  const card = failure
    ? describeFailure(text, failure)
    : withoutTakingBack(describeQuiz(text, game, analysis, view), view);
  const isStart = !view.attempt && !view.isShown && view.step === 0;
  const others = card.buttons.map((button) => (isDone ? { ...button, isMain: false } : button));
  const next = canContinue && !failure && nextMovesButton(text, view);
  return {
    ...card,
    sentences: isStart ? [describeReason(text, game, moment, analysis.level), ...card.sentences] : card.sentences,
    buttons: isDone
      ? [nextPuzzle(t, isLast), betterMoveButton(text, view), next, ...others].filter(Boolean)
      : [...others, { action: "skip", label: t("practiceSkip") }],
  };
}

export function describePracticeLine(text, game, analysis, { view, moment, line, isLast }) {
  const card = withWayToTheBetterMove(text, describeLine(text, game, analysis, line, moment, view), line, view);
  return { ...card, buttons: [nextPuzzle(text.t, isLast), ...card.buttons] };
}

function describeWin(text, analysis, { quiz, attempt }) {
  const { t, language } = text;
  const { move } = attempt;
  if (move.san.endsWith("#")) return t("endsGame");
  if (move.san.includes("=")) return t("promotedIt", { square: move.uci.slice(2, 4) });
  if (quiz.won) return t("wonIt", { trade: language.trade(quiz.won, { isPlain: isPlain(analysis) }) });
  return isPlain(analysis)
    ? t("nowAt_plain", { chance: describeChance(text, quiz.top) })
    : t("nowAt", { chance: Math.round(quiz.top) });
}

const CLEARLY_BETTER = 15;

function describeVerdict(text, analysis, view) {
  const { t } = text;
  const { quiz } = view;
  const { move, isGood, chance, reply } = view.attempt;
  if (quiz.isMate) {
    return {
      heading: isGood ? t("isMate") : t("notMate", { move: move.san }),
      isGood,
      sentences: [isGood ? t("isMateWhy", { move: move.san, played: quiz.played }) : t("takeBackAndLook")],
    };
  }
  const suffix = isPlain(analysis) ? "_plain" : "";
  const swing = suffix ? "" : t("accuracy", { accuracy: Math.round(chance) });
  if (!isGood) {
    const why = reply ? t(`notItWhy${suffix}`, { reply, chance: Math.round(chance) }) : t("takeBackAndLook");
    const helps = quiz.after !== undefined && chance >= quiz.after + CLEARLY_BETTER;
    const drop =
      suffix || quiz.top === undefined
        ? swing
        : t("swing", { before: Math.round(quiz.top), after: Math.round(chance) });
    return { heading: t(helps ? "helps" : "notIt", { move: move.san }), swing: drop, isGood, sentences: [why] };
  }
  return {
    heading: t(hasBetterMove(view) ? "worksNearly" : "works", { move: move.san }),
    isGood,
    sentences: describeSolution(text, analysis, view),
  };
}

function describeStopped(t, { kind, reply, piece, gain, price }) {
  const isOnePiece = gain?.length === 1 && gain[0].count === 1 && price.length === 0;
  const isThreat = Boolean(REASONS[kind].pattern);
  const threatened = isThreat ? (piece ?? (isOnePiece ? gain[0].piece : null)) : null;
  return threatened ? t("solution_stopsWinning", { reply, piece: threatened }) : t("solution_stops", { reply });
}

const findMove = (chess, uci) =>
  chess.moves({ square: uci.slice(0, 2), verbose: true }).find(({ to }) => to === uci.slice(2, 4));

function describeSolution(text, analysis, { fen, quiz, attempt: { move, chance, reply } }) {
  const { t } = text;
  const after = new Chess(move.fen);
  if (after.isGameOver()) return [t("endsGame")];
  const { captured } = new Chess(fen).move(move.san);
  const threat = quiz.isReply || quiz.wins?.kind.startsWith("misses") ? null : quiz.wins?.replyUci;
  const theirMove = threat && findMove(after, threat);
  const isStopped = threat && !theirMove;
  const isGuarded = theirMove && quiz.wins.reply.endsWith("#") && !theirMove.san.endsWith("#");
  const sentences = [
    captured && t("solution_takes", { piece: captured }),
    isStopped && describeStopped(t, quiz.wins),
    isGuarded && t("solution_guards", { reply: quiz.wins.reply.replace("#", "") }),
  ].filter(Boolean);
  if (quiz.after === undefined) {
    const now = isPlain(analysis)
      ? t("nowAt_plain", { chance: describeChance(text, chance) })
      : t("worksWhy", { reply, chance: Math.round(chance) });
    return [...sentences, now];
  }
  const [now, before] = [chance, quiz.after];
  const compared = isPlain(analysis)
    ? t("solution_compared_plain", {
        chance: describeChance(text, now),
        played: quiz.played,
        after: describeChance(text, before),
      })
    : t("solution_compared", { chance: Math.round(now), played: quiz.played, after: Math.round(before) });
  return [...sentences, compared];
}
