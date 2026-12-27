import { act, render, screen } from "@testing-library/react";
import { App } from "@/App.jsx";
import { readExampleAnswers } from "@/library/example-answers.js";
import EXAMPLES from "@/pages/examples.json";

vi.mock("@/usage/reports.js", () => ({ sendReport: vi.fn() }));
vi.mock("@/library/example-answers.js", () => ({ readExampleAnswers: vi.fn() }));

afterEach(() => vi.unstubAllGlobals());

test("shows the board while an example's answers download on a slow line", async () => {
  const answers = Promise.withResolvers();
  readExampleAnswers.mockReturnValue(answers.promise);
  vi.stubGlobal("Worker", vi.fn());
  const [example] = EXAMPLES;
  window.history.replaceState(null, "", example.address.replace("#", "?lang=en#"));

  render(<App />);
  expect(await screen.findByRole("heading", { level: 1, name: "Reading your game" })).toBeVisible();

  const { readExampleAnswers: readForReal } = await vi.importActual("@/library/example-answers.js");
  const known = await readForReal({ id: example.address.match(/[a-z]+-\d{3}/)[0] });
  await act(async () => answers.resolve(known));
  expect(await screen.findByRole("heading", { level: 1, name: example.headline.en })).toBeVisible();
});
