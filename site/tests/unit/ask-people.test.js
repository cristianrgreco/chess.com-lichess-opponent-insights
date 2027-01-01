import { reportError } from "@/usage/usage.js";

vi.mock("@/usage/usage.js", () => ({ reportError: vi.fn() }));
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

test("asks for the network of the player's level, in one worker for all questions", async () => {
  const guessMoves = askPeople(GAME);
  const answers = [guessMoves(START), guessMoves(START)];
  const [worker] = workers;
  expect(worker.asked).toEqual([
    { id: 1, address: "/people/maia-1500.pb", positions: START },
    { id: 2, address: "/people/maia-1500.pb", positions: START },
  ]);

  worker.answer({ id: 2, guesses: [] });
  worker.answer({ id: 1, guesses: GUESSES });

  expect(await Promise.all(answers)).toEqual([GUESSES, []]);
  expect(workers).toHaveLength(1);
});

test("can't compare a player without a rating", () => {
  expect(askPeople({ ...GAME, players: { you: { rating: null } } })).toBeNull();
});

test("gives up for the rest of the game when the network doesn't arrive, and says so once", async () => {
  const guessMoves = askPeople(GAME);
  const answers = [guessMoves(START), guessMoves(START)];
  workers[0].answer({ id: 1, problem: "answered 503", isDownload: true });
  workers[0].answer({ id: 2, problem: "answered 503", isDownload: true });

  expect(await Promise.all(answers)).toEqual([null, null]);
  expect(await guessMoves(START)).toBeNull();
  expect(workers[0].asked).toHaveLength(2);
  expect(reportError).toHaveBeenCalledTimes(1);
  expect(reportError.mock.calls[0][0]).toMatchObject({ name: "DownloadError", message: "answered 503" });
});

test("doesn't wait forever, and starts a new worker for the next game", async () => {
  vi.useFakeTimers();
  const answer = askPeople(GAME)(START);
  await vi.advanceTimersByTimeAsync(30_000);

  expect(await answer).toBeNull();
  expect(workers[0].isStopped).toBe(true);
  askPeople(GAME)(START);
  expect(workers).toHaveLength(2);
});

test("handles a worker that can't start itself, so that the window doesn't report it again", async () => {
  const answer = askPeople(GAME)(START);
  const event = { message: undefined, preventDefault: vi.fn() };
  workers[0].listeners.error(event);

  expect(await answer).toBeNull();
  expect(event.preventDefault).toHaveBeenCalled();
});
