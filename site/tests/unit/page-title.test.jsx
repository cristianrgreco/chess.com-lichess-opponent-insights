import { act, render, screen } from "@testing-library/react";
import { App } from "@/App.jsx";
import { navigate } from "@/hooks/useLocation.js";
import { LANGUAGES } from "@/text/index.js";

const { en, ru } = LANGUAGES;

test("goes back to the home page's title in the language that was chosen since", async () => {
  vi.stubGlobal("scrollTo", () => {});
  vi.spyOn(navigator, "languages", "get").mockReturnValue(["en-GB", "ru"]);
  window.history.replaceState(null, "", "/about");
  render(<App />);
  expect(document.title).toEqual(`${en.messages.about} · ${en.messages.name}`);

  await act(async () => screen.getByRole("button", { name: "Русский" }).click());
  expect(document.title).toEqual(`${ru.messages.about} · ${ru.messages.name}`);

  await act(async () => navigate("/"));
  expect(document.title).toEqual(ru.messages.homeTitle);
});
