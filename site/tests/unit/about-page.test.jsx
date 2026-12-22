import { readFileSync } from "node:fs";
import path from "node:path";
import { screen } from "@testing-library/react";
import { AboutPage } from "@/pages/AboutPage.jsx";
import { renderInEnglish } from "./support/render-in-english.jsx";

const PUBLIC = path.resolve(import.meta.dirname, "../../public");

test("names the engine's licence and source", () => {
  renderInEnglish(<AboutPage />);

  const licence = screen.getByRole("link", { name: "Licence" }).getAttribute("href");
  expect(readFileSync(path.join(PUBLIC, licence), "utf8")).toContain("GNU GENERAL PUBLIC LICENSE");
  expect(screen.getByRole("link", { name: "Source code" })).toHaveAttribute(
    "href",
    expect.stringMatching(/^https:\/\/github\.com\/nmrugg\/stockfish\.js/),
  );
});
