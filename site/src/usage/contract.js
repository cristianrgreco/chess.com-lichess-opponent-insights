export const USES = [
  "openHome",
  "openList",
  "openGame",
  "openExample",
  "openPractice",
  "giveName",
  "showBetter",
  "showReply",
  "showWhatIf",
  "showNext",
  "tryAnyMove",
  "findBoard",
  "startTry",
  "startOnBoard",
  "startReplay",
  "solvePart",
  "findNext",
  "solveFirst",
  "solveLater",
  "solveShown",
  "miss",
  "showAnswer",
  "leaveTry",
  "skip",
  "selectMoment",
  "stepThrough",
  "nextInsight",
  "nextGame",
  "finishPractice",
  "choosePattern",
  "chooseAverage",
  "chooseHasty",
  "chooseFilter",
  "sortGames",
  "loadOlder",
  "seeCompared",
  "seePatterns",
  "seeAverage",
  "seeHasty",
  "seeBestMove",
  "seeSlip",
  "readSlip",
  "seeRepeated",
  "openRepeated",
  "findLevel",
  "missLevel",
  "seeLevel",
  "openStore",
  "openOriginal",
  "problem_notFound",
  "problem_busy",
  "problem_offline",
  "problem_noAnswer",
  "problem_unfinished",
  "problem_notPublished",
  "problem_unsupported",
  "problem_unknown",
  "problem_engine",
];
export const PAGE = /^[a-z]{1,20}$/;
export const REASONS = ["wrong", "unclear", "obvious", "notTheReason", "somethingElse"];
export const WITHOUT_STOCKFISH = ["stopped", "slow", "failed"];
export const CARD_KINDS = ["answered", "unanswered", "unread"];
export const LEFT_TO = ["page", "elsewhere"];
export const LONGEST_AWAY_MS = 86_400_000;
export const LONGEST_WAIT_MS = 600_000;
export const EXTENSION_VERSION = /^\d{1,5}(?:\.\d{1,5}){1,3}$/;
export const APP_NAME = /^(?!(?:card|direct)$)[a-z0-9-]{2,40}$/;
export const LONGEST_NOTE = 280;
export const LONGEST_MESSAGE = 200;
export const RATING_BAND = 200;
export const SYSTEMS = ["Windows", "Android", "iPhone", "iPad", "CrOS", "Macintosh", "Linux"];
export const MOST_CORES = 8;
export const MOST_MEMORY_GB = 8;
