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

    await expect(stopAnalysis()).resolves.toBeUndefined();
    await expect(requestCard({ site: "lichess" })).resolves.toBeNull();
  });
});
