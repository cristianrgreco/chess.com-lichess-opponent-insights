import { Compared } from "@/components/Compared.jsx";
import { useLibrary } from "@/hooks/useLibrary.js";
import { recordedGame } from "../../../insights/tests/support/recorded-analysis.js";
import { renderInEnglish } from "./support/render-in-english.jsx";

vi.mock("@/hooks/useLibrary.js", () => ({ useLibrary: vi.fn() }));
vi.mock("@/hooks/useSeen.js", () => ({ useSeen: () => undefined }));

test("compares a game with the others, and not with itself under another ending", () => {
  const game = recordedGame("chesscom-031");
  const others = Array.from({ length: 8 }, (_, i) => ({ ...game, id: String(i) }));
  const accuracyOf = ({ id }) => ({ accuracy: { you: id === game.id ? 40 : 80, opponent: 80 } });
  useLibrary.mockReturnValue({ games: [{ ...game, ending: "agreement" }, ...others], storyOf: accuracyOf });

  renderInEnglish(<Compared game={{ ...game, ending: "other" }} accuracy={{ you: 40, opponent: 80 }} />);

  expect(document.querySelectorAll(".dots__dot:not(.dots__dot--this)")).toHaveLength(8);
});
