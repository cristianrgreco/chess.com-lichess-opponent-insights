import { fireEvent, screen, within } from "@testing-library/react";
import { useLibrary } from "@/hooks/useLibrary.js";
import { GamesPage } from "@/pages/GamesPage.jsx";
import { analyseRecorded } from "../../../insights/tests/support/recorded-analysis.js";
import { renderInEnglish } from "./support/render-in-english.jsx";

vi.mock("@/hooks/useLibrary.js", () => ({ useLibrary: vi.fn() }));
vi.mock("@/hooks/useSeen.js", () => ({ useSeen: () => undefined }));

const LIBRARY = {
  games: [],
  players: [],
  problems: [],
  storyOf: () => undefined,
  beingRead: new Set(),
  isChecking: false,
  asking: new Set(),
  batch: { id: 0, toRead: [], read: 0, total: 0, isNew: false },
};
const LISTED = ["chesscom-031", "chesscom-014", "chesscom-047", "chesscom-061", "chesscom-000", "chesscom-037"];

const show = (library) => {
  useLibrary.mockReturnValue({ ...LIBRARY, ...library });
  renderInEnglish(<GamesPage />);
};
const rows = () => [...document.querySelectorAll(".game-row")];

beforeEach(() => {
  window.history.replaceState(null, "", "/games");
});

test("says that a player has no finished games, only once it has looked", () => {
  show({});
  expect(screen.queryByText("No finished games found.")).toBeNull();

  show({ players: [["chesscom", "somebody"]] });
  expect(screen.getByText("No finished games found.")).toBeVisible();
});

test("turns the board of each site that it's asking, and covers no games", async () => {
  const { game } = await analyseRecorded(LISTED[0], { onlyTheStory: true });
  show({
    games: [{ ...game, playedAt: 1_797_000_000_000 }],
    players: [
      ["chesscom", "somebody"],
      ["lichess", "somebody"],
    ],
    isChecking: true,
    asking: new Set(["lichess"]),
  });

  const boards = [...document.querySelectorAll(".player-pill__squares")];
  expect(boards.map(({ classList }) => classList.contains("player-pill__squares--turning"))).toEqual([false, true]);
  expect(screen.getByRole("status")).toHaveTextContent("Checking for new games…");
  expect(screen.getByRole("status")).toHaveClass("visually-hidden");
});

test("counts only the games it lists when a common mistake is chosen", async () => {
  const analysed = await Promise.all(LISTED.map((id) => analyseRecorded(id, { onlyTheStory: true })));
  const stories = new Map(analysed.map(({ game, analysis }) => [game, analysis]));
  const games = [...stories.keys()].map((game, i) => ({ ...game, playedAt: 1_797_000_000_000 - i }));
  const storyOf = ({ id }) => [...stories].find(([game]) => game.id === id)[1];
  const lost = games.filter(({ result }) => result === "lost").length;
  show({ games, storyOf, players: [["chesscom", "somebody"]] });
  const lostButton = () => within(screen.getByRole("group", { name: "Result" })).getByRole("button", { name: /^Lost/ });
  expect(lostButton()).toHaveTextContent(`Lost${lost}`);
  expect(screen.getByRole("heading", { name: `Your most common mistakes in ${lost} losses` })).toBeVisible();

  const [mistake] = document.querySelectorAll(".pattern");
  fireEvent.click(mistake);

  expect(mistake).toHaveAttribute("aria-pressed", "true");
  expect(rows().length).toBeLessThan(lost);
  expect(lostButton()).toHaveTextContent(`Lost${rows().length}`);

  fireEvent.click(mistake);
  expect(rows()).toHaveLength(LISTED.length);
});

test("names only the site for a daily game, which has no clock", async () => {
  const { game } = await analyseRecorded(LISTED[0], { onlyTheStory: true });

  show({ games: [{ ...game, timeControl: null, playedAt: 1_797_000_000_000 }] });

  expect(rows()[0].querySelector(".game-row__details span").textContent).toEqual("Chess.com");
});
