import { fireEvent, render, screen, within } from "@testing-library/react";
import { App } from "@/App.jsx";
import { forgetLibrary, openLibrary } from "@/library/library.js";
import { lasting } from "@/storage/browser-storage.js";
import { readLanguage, savePlayers } from "@/storage/saved.js";
import { countUse } from "@/usage/usage.js";
import { blockStorage } from "./support/block-storage.js";

vi.mock("@/usage/usage.js", async (importOriginal) => ({ ...(await importOriginal()), countUse: vi.fn() }));

vi.mock("@/library/library.js", async (original) => {
  const library = await original();
  return { ...library, openLibrary: vi.fn(library.openLibrary) };
});

const open = (address) => {
  window.history.replaceState(null, "", address);
  render(<App />);
};
const address = () => window.location.pathname + window.location.search;

beforeEach(() => {
  lasting.clear();
  forgetLibrary();
  countUse.mockClear();
  openLibrary.mockClear();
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

test.each(["/games?result=lost", "/practice", "/replay"])(
  "sends a player without a username from %s to the form",
  (page) => {
    open(page);

    expect(address()).toEqual("/");
    expect(screen.getByLabelText("Chess.com username")).toBeVisible();
    expect(countUse.mock.calls).toEqual([["openHome"]]);
  },
);

const giveUsername = () => {
  fireEvent.change(screen.getByLabelText("Chess.com username"), { target: { value: "somebody" } });
  fireEvent.click(screen.getByRole("button", { name: "Show my games" }));
};

test("opens the list in a browser that lets no website store anything", () => {
  blockStorage();
  open("/");
  giveUsername();

  expect(address()).toEqual("/games");
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Your games");
  expect(screen.getByText("somebody")).toBeVisible();

  fireEvent.click(screen.getByRole("link", { name: "About" }));
  fireEvent.click(screen.getByRole("link", { name: "Your games" }));
  expect(screen.getByText("somebody")).toBeVisible();
});

test("looks for new games when the player comes back to the tab", async () => {
  savePlayers({ lichess: "somebody" });
  open("/games");
  const comeBack = (state) => {
    vi.spyOn(document, "visibilityState", "get").mockReturnValue(state);
    document.dispatchEvent(new Event("visibilitychange"));
  };

  comeBack("hidden");
  expect(openLibrary).toHaveBeenCalledTimes(1);
  comeBack("visible");
  expect(openLibrary).toHaveBeenCalledTimes(2);
  expect(openLibrary).toHaveBeenLastCalledWith({ lichess: "somebody" });
});

test("doesn't look for new games on the other pages, where a finished set of puzzles would be replaced", () => {
  savePlayers({ lichess: "somebody" });
  open("/replay");
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  document.dispatchEvent(new Event("visibilitychange"));

  expect(openLibrary).toHaveBeenCalledTimes(1);
});

test("opens the list once a username is given, and marks it as the page it's on", () => {
  open("/games");
  giveUsername();

  expect(address()).toEqual("/games");
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Your games");
  const pages = within(screen.getByRole("navigation")).getAllByRole("link");
  expect(pages.map((link) => [link.textContent, link.getAttribute("aria-current")])).toEqual([
    ["Your games", "page"],
    ["Practice", null],
  ]);
});

test("ignores a slash at the end of an address", () => {
  open("/about/");

  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("About");
});

test("takes the focus to the next page, and tells a screen reader which one it is", () => {
  open("/about");
  const announced = document.querySelector(".page > [aria-live]");
  expect(announced).toHaveTextContent(/^About$/);
  expect(document.body).toHaveFocus();
  const link = screen.getByRole("contentinfo").querySelector('[href="/privacy"]');
  link.focus();

  fireEvent.click(link);

  expect(screen.getByRole("main")).toHaveFocus();
  expect(announced).toHaveTextContent(/^Privacy$/);
  fireEvent.blur(screen.getByRole("main"));
  expect(screen.getByRole("main")).not.toHaveAttribute("tabindex");
});

test("keeps the language that the player switches to on the next page, and leaves the address as it was", () => {
  vi.spyOn(navigator, "languages", "get").mockReturnValue(["en-GB", "ru"]);
  open("/lichess/abcd1234?side=black&ref=your-app#moves");

  fireEvent.click(screen.getByRole("button", { name: "Русский" }));
  expect(document.documentElement).toHaveAttribute("lang", "ru");
  expect(address() + window.location.hash).toEqual("/lichess/abcd1234?side=black&ref=your-app#moves");
  expect(readLanguage()).toEqual("ru");

  fireEvent.click(screen.getByRole("link", { name: "О сайте" }));
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("О сайте");
  expect(screen.getByRole("button", { name: "English" })).toBeVisible();
});

test("takes the language from the browser, and never from a link", () => {
  open("/about?lang=ru");

  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("About");
});

test("keeps a player whose username it knows on the list, and links to it from other pages", () => {
  savePlayers({ lichess: "somebody" });
  open("/games?result=lost");
  expect(address()).toEqual("/games?result=lost");

  fireEvent.click(screen.getByRole("link", { name: "About" }));
  expect(screen.getByRole("link", { name: "Your games" })).toHaveAttribute("href", "/games?result=lost");
});
