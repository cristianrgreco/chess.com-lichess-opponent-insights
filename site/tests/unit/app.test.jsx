import { fireEvent, render, screen } from "@testing-library/react";
import { App } from "@/App.jsx";
import { forgetLibrary } from "@/library/library.js";
import { readLanguage, savePlayers } from "@/storage/saved.js";
import { countUse } from "@/usage/usage.js";

vi.mock("@/usage/usage.js", async (importOriginal) => ({ ...(await importOriginal()), countUse: vi.fn() }));

const open = (address) => {
  window.history.replaceState(null, "", address);
  render(<App />);
};
const address = () => window.location.pathname + window.location.search;

beforeEach(() => {
  localStorage.clear();
  forgetLibrary();
  countUse.mockClear();
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    "fetch",
    vi.fn(() => new Promise(() => {})),
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("sends a player without a username from the list of games to the home page, in the same language", () => {
  open("/games?lang=ru");

  expect(address()).toEqual("/?lang=ru");
  expect(screen.getByLabelText("Имя на Chess.com")).toBeVisible();
  expect(countUse.mock.calls).toEqual([["openHome"]]);
});

test("opens the list once a username is given, without a link to the page it's on", () => {
  open("/games?lang=en");
  fireEvent.change(screen.getByLabelText("Chess.com username"), { target: { value: "somebody" } });
  fireEvent.click(screen.getByRole("button", { name: "Show my games" }));

  expect(address()).toEqual("/games");
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Your games");
  expect(screen.queryByRole("link", { name: "Your games" })).toBeNull();
});

test("changes the language on a link that names one, and keeps the rest of the address", () => {
  open("/lichess/abcd1234?side=black&lang=ru&ref=your-app#moves");

  fireEvent.click(screen.getByRole("button", { name: "English" }));

  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Reading your game");
  expect(address() + window.location.hash).toEqual("/lichess/abcd1234?side=black&ref=your-app#moves");
  expect(readLanguage()).toEqual("en");
});

test("keeps a player whose username it knows on the list, and links to it from other pages", () => {
  savePlayers({ lichess: "somebody" });
  open("/games?lang=en");
  expect(address()).toEqual("/games?lang=en");

  fireEvent.click(screen.getByRole("link", { name: "About" }));
  expect(screen.getByRole("link", { name: "Your games" })).toHaveAttribute("href", "/games?lang=en");
});
