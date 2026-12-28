import { fireEvent } from "@testing-library/react";
import { Usernames } from "@/components/Usernames.jsx";
import { renderInEnglish } from "./support/render-in-english.jsx";

const usernames = (...asking) => <Usernames usernames={{ chesscom: "somebody" }} asking={new Set(asking)} />;
const board = () => document.querySelector(".username__squares");
const NAME_IN_JSDOM = "webkitAnimationIteration";
const endTurn = () => fireEvent(board(), new Event(NAME_IN_JSDOM, { bubbles: true }));
const TURNING = "username__squares--turning";

test("finishes the board's turn after the site has answered", () => {
  const { rerender } = renderInEnglish(usernames("chesscom"));
  expect(board()).toHaveClass(TURNING);
  endTurn();
  expect(board()).toHaveClass(TURNING);

  rerender(usernames());
  expect(board()).toHaveClass(TURNING);
  endTurn();
  expect(board()).not.toHaveClass(TURNING);

  rerender(usernames("chesscom"));
  expect(board()).toHaveClass(TURNING);
});
