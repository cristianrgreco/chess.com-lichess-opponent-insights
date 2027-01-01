import { readFileSync } from "node:fs";
import path from "node:path";
import { screen } from "@testing-library/react";
import { AboutPage } from "@/pages/AboutPage.jsx";
import { renderInEnglish } from "./support/render-in-english.jsx";

const PUBLIC = path.resolve(import.meta.dirname, "../../public");

test("names the licence and source of Stockfish and Maia", () => {
  renderInEnglish(<AboutPage />);

  const addressesOf = (name) => screen.getAllByRole("link", { name }).map((link) => link.getAttribute("href"));
  for (const licence of addressesOf("Licence")) {
    expect(readFileSync(path.join(PUBLIC, licence), "utf8")).toContain("GNU GENERAL PUBLIC LICENSE");
  }
  expect(addressesOf("Source code")).toEqual([
    expect.stringMatching(/^https:\/\/github\.com\/nmrugg\/stockfish\.js/),
    "https://github.com/CSSLab/maia-chess",
  ]);
});
