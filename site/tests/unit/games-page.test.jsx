import { fireEvent, screen, within } from "@testing-library/react";
import { useLibrary } from "@/hooks/useLibrary.js";
import EXAMPLES from "@/pages/examples.json";
import { GamesPage } from "@/pages/GamesPage.jsx";
import { savePlayers } from "@/storage/saved.js";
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
  read: 0,
  readable: 0,
};
const LISTED = ["chesscom-031", "chesscom-014", "chesscom-047", "chesscom-061", "chesscom-000", "chesscom-037"];

const show = (library) => {
  useLibrary.mockReturnValue({ ...LIBRARY, ...library });
  renderInEnglish(<GamesPage />);
};
const rows = () => [...document.querySelectorAll(".game-row")];

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, "", "/games");
});

test("asks for a username when it doesn't know one, and shows the examples as they'd be in the list", () => {
  show({});

  expect(screen.getByLabelText("Chess.com username")).toBeVisible();
  expect(screen.getByLabelText("Lichess username")).toBeVisible();
  expect(rows().map((row) => row.getAttribute("href"))).toEqual(EXAMPLES.map(({ address }) => address));
  EXAMPLES.forEach(({ headline, why }, i) => {
    expect(rows()[i]).toHaveTextContent(headline.en);
    expect(rows()[i]).toHaveTextContent(why.en);
  });
  expect(screen.queryByText("No finished games found.")).toBeNull();
  expect(screen.queryByText("Change usernames")).toBeNull();
});

test("says that a player has no finished games, only once it has looked", () => {
  savePlayers({ chesscom: "somebody" });
  show({});
  expect(screen.queryByText("No finished games found.")).toBeNull();
  expect(screen.queryByLabelText("Chess.com username")).toBeNull();
  expect(rows()).toHaveLength(0);

  show({ players: [["chesscom", "somebody"]] });
  expect(screen.getByText("No finished games found.")).toBeVisible();
  expect(rows()).toHaveLength(EXAMPLES.length);
});

test("counts only the games it lists when a common mistake is chosen", async () => {
  const analysed = await Promise.all(LISTED.map((id) => analyseRecorded(id, { onlyTheStory: true })));
  const stories = new Map(analysed.map(({ game, analysis }) => [game, analysis]));
  const games = [...stories.keys()].map((game, i) => ({ ...game, playedAt: 1_797_000_000_000 - i }));
  const storyOf = ({ id }) => [...stories].find(([game]) => game.id === id)[1];
  const lost = games.filter(({ result }) => result === "lost").length;
  show({ games, storyOf, players: [["chesscom", "somebody"]], read: games.length, readable: games.length });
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
