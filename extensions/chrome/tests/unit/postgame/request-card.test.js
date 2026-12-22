import { USUAL_COLOURS } from "@site/board-colours.js";
import { requestCard, stopAnalysis } from "@/postgame/request-card.js";

const invalidated = () => {
  throw new Error("Extension context invalidated.");
};

describe("when the extension was updated while the page was open", () => {
  test.each([
    ["has no runtime", undefined],
    ["has a runtime that no longer answers", { sendMessage: invalidated }],
    ["is replaced at that moment", { id: "extension", sendMessage: invalidated }],
  ])("fails quietly if the page %s", async (_, runtime) => {
    vi.stubGlobal("chrome", { ...chrome, runtime });

    const card = requestCard({ site: "lichess" });

    await expect(stopAnalysis()).resolves.toBeUndefined();
    await expect(card).resolves.toBeNull();
  });
});

test("only stops an analysis that this page asked for", async () => {
  const card = Promise.withResolvers();
  const sendMessage = vi.fn(async ({ action }) => (action === "FIND_POSTGAME_CARD" ? card.promise : undefined));
  vi.stubGlobal("chrome", { ...chrome, runtime: { id: "extension", sendMessage } });

  await stopAnalysis();
  expect(sendMessage).not.toHaveBeenCalled();

  const requested = requestCard({ site: "lichess" });
  await stopAnalysis();
  expect(sendMessage).toHaveBeenLastCalledWith({ action: "STOP_POSTGAME_ANALYSIS" });
  card.resolve(null);
  await requested;
});

test("gives the card the site's usual colours when the board's picture can't be loaded", async () => {
  const card = { address: "https://chessgameinsights.com/chesscom/1#side=white" };
  vi.stubGlobal("chrome", { ...chrome, runtime: { id: "extension", sendMessage: async () => card } });
  vi.stubGlobal(
    "Image",
    class {
      decode = () => Promise.reject(new Error("Not found"));
    },
  );
  document.body.innerHTML = '<wc-chess-board style="background-image: url(https://assets.example/board.svg)" />';

  expect(await requestCard({ site: "chesscom" })).toMatchObject({ ...card, colours: USUAL_COLOURS.chesscom });
});
