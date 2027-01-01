import { Chess } from "chess.js";
import { passTurn, toMove } from "./board.js";
import { ALPHABET, decodeMoves, encodeMove } from "./handoff.js";

const FORMAT = "1";
const END = "*";
const SEARCHES = [10_000, 100_000, 400_000, 1_000_000];
const [FIRST_READ] = SEARCHES;
const KINDS = ["position", "threat", "moves"];
const LONGEST_LINE = 20;
const NOT_ASKED = 0;
const LEVEL = 1001;
const MOST_CENTIPAWNS = 1000;
const LONGEST_MATE = 1000;
const MATES = 2001;
const MATES_AGAINST = 3002;
const MOVE_WITH_SCORE = /([\w-]{2}(?:\.[nbrq])?)([\w-]{2})/g;

const encodeNumber = (number) => ALPHABET[Math.floor(number / ALPHABET.length)] + ALPHABET[number % ALPHABET.length];
const decodeNumber = ([high, low]) => ALPHABET.indexOf(high) * ALPHABET.length + ALPHABET.indexOf(low);
const within = (most, number) => Math.max(-most, Math.min(most, number));

function encodeScore({ cp, mate }) {
  if (mate === null) return encodeNumber(LEVEL + within(MOST_CENTIPAWNS, cp));
  return encodeNumber((mate > 0 ? MATES : MATES_AGAINST) + Math.min(LONGEST_MATE, Math.abs(mate)));
}

export function checksumOf(text) {
  const sum = Array.from(text).reduce((total, letter) => (total * 31 + letter.charCodeAt(0)) % ALPHABET.length ** 2, 0);
  return encodeNumber(sum);
}

function insist(isRight) {
  if (!isRight) throw new Error("These answers are damaged");
}

function decodeScore(text) {
  const number = decodeNumber(text);
  insist(number > NOT_ASKED && number <= MATES_AGAINST + LONGEST_MATE);
  if (number >= MATES_AGAINST) return { cp: null, mate: MATES_AGAINST - number };
  if (number > MATES) return { cp: null, mate: number - MATES };
  return { cp: number - LEVEL, mate: null };
}

function plyOf(fen) {
  const [, turn, , , , fullmoves] = fen.split(" ");
  return (Number(fullmoves) - 1) * 2 + (turn === "w" ? 0 : 1);
}

function createMoveFinder(positions) {
  const known = {};
  const listMoves = (ply) => new Chess(positions[ply]).moves({ verbose: true }).map(({ after, lan }) => [after, lan]);
  return (ply, fen) => (positions[ply] ? (known[ply] ??= new Map(listMoves(ply))).get(fen) : undefined);
}

function findQuestion({ positions }, fen, findMove) {
  const ply = plyOf(fen);
  if (positions[ply] === fen) return { kind: "position", ply };
  const passed = [ply - 1, ply, ply + 1].find((other) => positions[other] && passTurn(positions[other]) === fen);
  if (passed !== undefined) return { kind: "threat", ply: passed };
  const move = findMove(ply - 1, fen);
  return move ? { kind: "moves", ply: ply - 1, move } : null;
}

const encodeHeader = ({ kind, ply }, nodes) =>
  ALPHABET[KINDS.indexOf(kind) * SEARCHES.length + SEARCHES.indexOf(nodes)] + encodeNumber(ply);

function decodeHeader(text) {
  const index = ALPHABET.indexOf(text[0]);
  insist(index >= 0 && index < KINDS.length * SEARCHES.length);
  const [kind, nodes] = [KINDS[Math.floor(index / SEARCHES.length)], SEARCHES[index % SEARCHES.length]];
  return { kind, nodes, ply: decodeNumber(text.slice(1)) };
}

export function packAnswers(game, answers) {
  const quick = game.positions.map(() => encodeNumber(NOT_ASKED));
  const deeper = [];
  const moves = new Map();
  const findMove = createMoveFinder(game.positions);
  for (const [asked, answer] of Object.entries(answers)) {
    const nodes = Number(asked.split(" ", 1)[0]);
    const question = findQuestion(game, asked.slice(asked.indexOf(" ") + 1), findMove);
    if (!question || !SEARCHES.includes(nodes)) continue;
    const header = encodeHeader(question, nodes);
    const score = encodeScore(answer);
    if (question.kind === "moves") moves.set(header, (moves.get(header) ?? "") + encodeMove(question.move) + score);
    else if (question.kind === "position" && nodes === FIRST_READ) quick[question.ply] = score;
    else deeper.push(header + score + answer.pv.slice(0, LONGEST_LINE).map(encodeMove).join(""));
  }
  const grouped = Array.from(moves, ([header, scores]) => header + scores);
  const packed = [quick.join(""), ...deeper, ...grouped].join(END);
  return FORMAT + checksumOf(packed) + packed;
}

function playLine(fen, text, { mate }) {
  const chess = new Chess(fen);
  const line = decodeMoves(text);
  insist(line.length > 0 && line.map(encodeMove).join("") === text);
  line.forEach((uci, i) => {
    chess.move(toMove(uci));
    insist(i > 0 || mate !== 1 || chess.isCheckmate());
  });
  return line;
}

function readPart({ positions }, part) {
  const { kind, nodes, ply } = decodeHeader(part.slice(0, 3));
  const fen = positions[ply];
  const body = part.slice(3);
  if (kind === "moves") {
    const scored = Array.from(body.matchAll(MOVE_WITH_SCORE));
    insist(scored.map(([part]) => part).join("") === body);
    return scored.map(([, move, score]) => {
      const chess = new Chess(fen);
      chess.move(toMove(...decodeMoves(move)));
      return [`${nodes} ${chess.fen()}`, { ...decodeScore(score), pv: [] }];
    });
  }
  const asked = kind === "threat" ? passTurn(fen) : fen;
  const score = decodeScore(body.slice(0, 2));
  return [[`${nodes} ${asked}`, { ...score, pv: playLine(asked, body.slice(2), score) }]];
}

export function unpackAnswers(game, text) {
  if (!text?.startsWith(FORMAT)) return null;
  const [checksum, packed] = [text.slice(1, 3), text.slice(3)];
  if (checksum !== checksumOf(packed)) return null;
  const [quick, ...parts] = packed.split(END);
  const scores = quick.match(/../g) ?? [];
  if (scores.length !== game.positions.length) return null;
  try {
    const known = scores.flatMap((score, ply) =>
      decodeNumber(score) === NOT_ASKED
        ? []
        : [[`${FIRST_READ} ${game.positions[ply]}`, { ...decodeScore(score), pv: [] }]],
    );
    return Object.fromEntries([...known, ...parts.flatMap((part) => readPart(game, part))]);
  } catch {
    return null;
  }
}
