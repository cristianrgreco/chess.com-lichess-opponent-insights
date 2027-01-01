import { countUse, reportError } from "@/usage/usage.js";

vi.mock("@/usage/usage.js", () => ({ countUse: vi.fn(), reportError: vi.fn() }));
const workers = [];
vi.mock("@/people/people-worker.js?worker", () => ({
  default: class {
    asked = [];
    isStopped = false;
    listeners = {};
    constructor() {
      workers.push(this);
    }
    addEventListener(name, listener) {
      this.listeners[name] = listener;
    }
    postMessage(question) {
      this.asked.push(question);
    }
    terminate() {
      this.isStopped = true;
    }
    answer(data) {
      this.listeners.message({ data });
    }
  },
}));

const GAME = { site: "lichess", players: { you: { rating: 1520 }, opponent: {} } };
const START = ["rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"];
const GUESSES = [{ uci: "e2e4", share: 1 }];

let askPeople;
beforeEach(async () => {
  workers.length = 0;
  vi.resetModules();
  ({ askPeople } = await import("@/people/ask-people.js"));
});
afterEach(() => vi.useRealTimers());

const ADDRESS = "/people/maia-1500.pb";
const answerNext = async (answer) => {
  const [worker] = workers;
  const { id } = await vi.waitFor(() => {
    const unanswered = worker.asked.find((question) => !question.isAnswered);
    expect(unanswered).toBeDefined();
    return unanswered;
  });
  worker.asked.find((question) => question.id === id).isAnswered = true;
  worker.answer({ id, ...answer });
};

test("gets the network of the player's level once, in one worker for all questions", async () => {
  const people = askPeople(GAME);
  people.prepare();
  const answers = [people.guessMoves(START), people.guessMoves(START)];
  expect(workers[0].asked).toEqual([{ id: 1, address: ADDRESS, positions: null }]);

  await answerNext({ guesses: null });
  await answerNext({ guesses: GUESSES });
  await answerNext({ guesses: [] });

  expect(await Promise.all(answers)).toEqual([GUESSES, []]);
  expect(countUse.mock.calls).toEqual([["findLevel"]]);
  expect(workers).toHaveLength(1);
});

test("can't compare a player without a rating", () => {
  expect(askPeople({ ...GAME, players: { you: { rating: null } } })).toBeNull();
});

test("gives up for the rest of the game when the network doesn't arrive, and says so once", async () => {
  const people = askPeople(GAME);
  const answers = [people.guessMoves(START), people.guessMoves(START)];
  await answerNext({ problem: "answered 503", isDownload: true });

  expect(await Promise.all(answers)).toEqual([null, null]);
  expect(await people.guessMoves(START)).toBeNull();
  expect(workers[0].asked).toHaveLength(1);
  expect(reportError).toHaveBeenCalledTimes(1);
  expect(reportError.mock.calls[0][0]).toMatchObject({ name: "DownloadError", message: "answered 503" });
});

test("doesn't keep a game waiting for a slow download, which goes on for the next question", async () => {
  vi.useFakeTimers();
  const people = askPeople(GAME);
  const answer = people.guessMoves(START);
  await vi.advanceTimersByTimeAsync(1000);
  expect(await answer).toBeNull();
  vi.useRealTimers();

  const next = people.guessMoves(START);
  await answerNext({ guesses: null });
  await answerNext({ guesses: GUESSES });

  expect(await next).toEqual(GUESSES);
  expect(workers[0].isStopped).toBe(false);
  expect(countUse.mock.calls).toEqual([["missLevel"]]);
});

test("waits for a guess for as long as it takes once the network is there", async () => {
  vi.useFakeTimers();
  const people = askPeople(GAME);
  const answer = people.guessMoves(START);
  workers[0].answer({ id: 1, guesses: null });
  await vi.advanceTimersByTimeAsync(5000);
  workers[0].answer({ id: 2, guesses: GUESSES });

  expect(await answer).toEqual(GUESSES);
});

test("handles a worker that can't start itself, so that the window doesn't report it again", async () => {
  const answer = askPeople(GAME).guessMoves(START);
  const event = { message: undefined, preventDefault: vi.fn() };
  workers[0].listeners.error(event);

  expect(await answer).toBeNull();
  expect(event.preventDefault).toHaveBeenCalled();
});
