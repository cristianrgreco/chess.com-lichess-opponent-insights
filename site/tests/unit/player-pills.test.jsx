import { fireEvent } from "@testing-library/react";
import { PlayerPills } from "@/components/PlayerPills.jsx";
import { renderInEnglish } from "./support/render-in-english.jsx";

const pills = (...asking) => <PlayerPills usernames={{ chesscom: "somebody" }} asking={new Set(asking)} />;
const board = () => document.querySelector(".player-pill__squares");
const NAME_IN_JSDOM = "webkitAnimationIteration";
const endTurn = () => fireEvent(board(), new Event(NAME_IN_JSDOM, { bubbles: true }));
const TURNING = "player-pill__squares--turning";

test("finishes the board's turn after the site has answered", () => {
  const { rerender } = renderInEnglish(pills("chesscom"));
  expect(board()).toHaveClass(TURNING);
  endTurn();
  expect(board()).toHaveClass(TURNING);

  rerender(pills());
  expect(board()).toHaveClass(TURNING);
  endTurn();
  expect(board()).not.toHaveClass(TURNING);

  rerender(pills("chesscom"));
  expect(board()).toHaveClass(TURNING);
});
