import { MISTAKE_TIPS } from "../../src/library/mistake-tips.js";
import { createText, LANGUAGES } from "../../src/text/index.js";
import {
  addressOf,
  card,
  expect,
  gameCalled,
  heading,
  holdEngine,
  isExplained,
  playOn,
  showMoves,
  test,
} from "./fixtures.js";
import {
  BEHIND_ON_THE_CLOCK,
  everythingRead,
  json,
  LISTED,
  rememberPlayer,
  rows,
  showChesscomGames,
  showGames,
  showLichessGamesLate,
  status,
  WORSE_AFTER_THE_OPENING,
} from "./player-games.js";

const READ = [...LISTED, "chesscom-061", "chesscom-000", "chesscom-033"];
const WIDEST_FONT = 'Verdana, "DejaVu Sans"';
const FOUR_KINDS = ["031", "033", "014", "003", "022", "071", "030", "011"].map((id) => `chesscom-${id}`);

async function showGamesOnPhone(page) {
  await page.setViewportSize({ width: 390, height: 664 });
  await rememberPlayer(page, { chesscom: "somebody", lichess: "somebody" });
  await showChesscomGames(page, READ);
  await page.route("https://lichess.org/**", (route) => route.fulfill(json("")));
  await page.goto("/games");
  await everythingRead(page);
}

const overflowing = (page) =>
  page.evaluate(() =>
    [document.documentElement, ...document.querySelectorAll("main *")]
      .filter(({ scrollWidth, clientWidth }) => clientWidth > 0 && scrollWidth > clientWidth + 1)
      .map(({ tagName, className }) => `${tagName} ${className}`),
  );

const tooWide = (elements) =>
  elements.evaluateAll((all) =>
    all.filter(({ scrollWidth, clientWidth }) => scrollWidth > clientWidth).map(({ textContent }) => textContent),
  );

const tooTall = (elements) =>
  elements.evaluateAll((all) =>
    all.filter(({ scrollHeight, clientHeight }) => scrollHeight > clientHeight).map(({ textContent }) => textContent),
  );

for (const { lang, locale, looked } of [
  { lang: "en", locale: "en-GB", looked: "12.34" },
  { lang: "ru", locale: "ru-RU", looked: "12,34" },
]) {
  test.describe(`in ${lang}`, () => {
    test.use({ locale });

    test("fits the about and privacy pages at every width", async ({ page }) => {
      for (const path of ["/about", "/privacy"]) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        for (const width of [320, 360, 390, 430, 768, 1280]) {
          await page.setViewportSize({ width, height: 800 });
          expect(await overflowing(page), `${path} at ${width}`).toEqual([]);
        }
      }
    });

    test("fits the home page at every width", async ({ page }) => {
      await page.goto("/");
      await expect(page.locator(".example")).toHaveCount(3);
      await page.evaluate(() => document.fonts.ready);

      for (const width of [320, 340, 360, 430, 500, 768, 900, 1024, 1100, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        expect(await overflowing(page), `at ${width}`).toEqual([]);
        expect(await tooTall(page.locator(".step__picture")), `at ${width}`).toEqual([]);
      }
    });

    for (const id of ["chesscom-031", "chesscom-047", "chesscom-062", "lichess-113"]) {
      test(`fits ${id} at every width`, async ({ page }) => {
        await page.goto(addressOf(gameCalled(id)));
        await expect(page.locator("html")).toHaveAttribute("lang", lang);
        await expect(page.locator(".advice")).toBeVisible();
        await expect(page.locator(".moments__note")).toHaveCount(0);
        await showMoves(page);

        for (const width of [320, 390, 768, 900, 1280]) {
          await page.setViewportSize({ width, height: 800 });
          expect(await overflowing(page), `at ${width}`).toEqual([]);
        }
      });
    }

    test("fits the answer to a tried move at every width", async ({ page }) => {
      await page.goto(addressOf(gameCalled("chesscom-031")));
      await isExplained(page);

      await playOn(page.locator(".game__position .board"))("a4", "a7");
      await expect(card(page).locator(".sign.bad")).toBeVisible();

      for (const [width, height] of [
        [320, 640],
        [360, 640],
        [640, 280],
        [1280, 800],
      ]) {
        await page.setViewportSize({ width, height });
        expect(await tooWide(page.locator(".card *")), `at ${width}`).toEqual([]);
      }
    });

    test("shows the whole answer to a missing game in a narrow window, with its arrow, while games are read", async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await holdEngine(page);
      await rememberPlayer(page);
      await showChesscomGames(page, READ);
      const { t } = createText(lang);
      const answer = page.getByText(t("missingGameWhy"));
      const label = page.getByRole("button", { name: t("missingGame") });
      const isSeen = (box) => {
        const { left, right, top, bottom } = box.getBoundingClientRect();
        const middle = (left + right) / 2;
        const isWithin = left >= 0 && right <= window.innerWidth && top >= 0 && bottom <= window.innerHeight;
        return isWithin && [top + 3, bottom - 3].every((y) => document.elementFromPoint(middle, y) === box);
      };

      const pointsAt = (box, label) => {
        const { left, right, top } = label.getBoundingClientRect();
        const { x, right: end, bottom } = box.getBoundingClientRect();
        const arrow = x + parseFloat(getComputedStyle(box, "::after").left);
        const isOnTheBox = arrow > x && arrow < end;
        return isOnTheBox && arrow > left && arrow < right && Math.abs(top - bottom) < 10;
      };

      for (const [width, height] of [
        [320, 568],
        [375, 553],
        [390, 664],
        [540, 664],
      ]) {
        await page.setViewportSize({ width, height });
        await page.goto("/games");
        await expect(status(page)).toBeVisible();
        await label.scrollIntoViewIfNeeded();
        await label.evaluate((button) => button.click());
        expect(await answer.evaluate(isSeen), `at ${width}`).toBe(true);
        expect(await answer.evaluate(pointsAt, await label.elementHandle()), `arrow at ${width}`).toBe(true);
      }

      for (const width of [320, 540, 1280]) {
        await page.setViewportSize({ width, height: 664 });
        await expect
          .poll(async () => answer.evaluate(pointsAt, await label.elementHandle()), `arrow after a change to ${width}`)
          .toBe(true);
      }
    });

    test("keeps the answer to a missing game open while the mouse goes from the question to it", async ({ page }) => {
      await rememberPlayer(page);
      await showChesscomGames(page, READ);
      const { t } = createText(lang);
      const answer = page.getByText(t("missingGameWhy"));
      await page.goto("/games");

      await page.getByRole("button", { name: t("missingGame") }).hover();
      await expect(answer).toBeVisible();
      const { x, y, height } = await answer.boundingBox();
      expect(y + height, "covers no game").toBeLessThanOrEqual((await rows(page).first().boundingBox()).y);
      await page.mouse.move(x + 100, y + 40, { steps: 20 });
      await expect(answer).toBeVisible();
      await page.mouse.move(0, 0);
      await expect(answer).toHaveCount(0);
    });

    test("keeps the answer open near the top of the window, and lets a click through to the game under it", async ({
      page,
    }) => {
      await rememberPlayer(page);
      await showChesscomGames(page, READ);
      const { t } = createText(lang);
      const answer = page.getByText(t("missingGameWhy"));
      const question = page.getByRole("button", { name: t("missingGame") });
      await page.goto("/games");
      await everythingRead(page);
      await question.evaluate((label) => scrollTo(0, label.getBoundingClientRect().top + scrollY - 20));

      await question.hover();
      const { x, y, height } = await answer.boundingBox();
      await page.mouse.move(x + 100, y + height / 2, { steps: 20 });
      await expect(answer).toBeVisible();
      await page.mouse.down();
      await page.mouse.up();
      await expect(page).not.toHaveURL(/games$/);
    });

    test("shows every headline whole in the list of games on a phone", async ({ page }) => {
      await showGamesOnPhone(page);
      expect(await tooWide(rows(page).locator(".game-row__text > *"))).toEqual([]);
    });

    test("keeps what Stockfish is doing on one row while it reads a game, on phones too", async ({ page }) => {
      await holdEngine(page);
      const { t } = createText(lang);
      await page.goto(addressOf(gameCalled("chesscom-031")));
      const step = page.locator(".reading__step");
      await expect(step).toHaveText(t("readingMove", { move: 1, total: 20 }));
      await step.evaluate(
        (row, [ahead, count]) => {
          row.firstElementChild.textContent = ahead;
          row.insertAdjacentHTML("beforeend", `<p>${count}</p>`);
        },
        [t("movesAhead", { movesAhead: 10 }), t("lookedAt", { looked })],
      );

      for (const width of [360, 390, 430, 768, 900, 1000, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        const tops = await step
          .locator("p")
          .evaluateAll((texts) => texts.map((text) => text.getBoundingClientRect().top));
        expect(new Set(tops).size, `at ${width}`).toEqual(1);
        expect(await overflowing(page), `at ${width}`).toEqual([]);
      }
    });
  });
}

test("on a phone, keeps the board in view as the card changes it, or the text when the phone is held sideways", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto(addressOf(gameCalled("chesscom-062")));
  await isExplained(page);
  const board = page.locator(".game__position .board");

  for (const [button, move] of [
    ["Show a better move", "29.Qc7"],
    ["Next: move 21", "21.Rf3"],
    ["Show a better move", "21.Qxe4"],
    ["Next: move 26", "26…\u2060b6"],
  ]) {
    await card(page).getByRole("button", { name: button }).click();
    await expect(heading(page)).toHaveText(move);
    await expect(board, `after ${button}`).toBeInViewport({ ratio: 1 });
    await expect(card(page).locator(".button--main"), `after ${button}`).toBeInViewport();
  }

  await page.locator("button.moment").last().click();
  await expect(board).toBeInViewport({ ratio: 1 });
  await showMoves(page);
  for (const pressed of [".move-list__move >> nth=20", ".chart", ".times"]) {
    await page.locator(pressed).scrollIntoViewIfNeeded();
    await page.locator(pressed).click();
    await expect(board, `after pressing ${pressed}`).toBeInViewport({ ratio: 1 });
  }

  await page.setViewportSize({ width: 740, height: 330 });
  await page.locator("button.moment").nth(1).click();
  await expect(heading(page)).toBeInViewport({ ratio: 1 });
  await card(page).getByRole("button", { name: "Try it yourself" }).click();
  await expect(heading(page)).toHaveText("What would you play?");
  await expect(heading(page)).toBeInViewport({ ratio: 1 });
  await expect(page.locator(".game__position .board")).toBeInViewport({ ratio: 1 });
});

test("on a phone, goes back to the board while replaying mistakes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await showChesscomGames(page, ["chesscom-031", "chesscom-014", "chesscom-003"]);
  await rememberPlayer(page);
  await page.goto("/practice");
  const board = page.locator(".game__position .board");

  for (const button of ["Skip", "Show me"]) {
    await page.locator(".footer").scrollIntoViewIfNeeded();
    await page.getByRole("button", { name: button }).click();
    await expect(board, `after ${button}`).toBeInViewport({ ratio: 1 });
  }
});

test("keeps the line about the game above its title, while the game is read and after", async ({ page }) => {
  const start = await holdEngine(page);
  await page.goto(addressOf(gameCalled("chesscom-031")));
  const line = page.locator(".game-line");
  const isAboveTheTitle = async (width) => {
    await page.setViewportSize({ width, height: 800 });
    const [text, title] = [await line.boundingBox(), await page.locator("h1").boundingBox()];
    return text.y + text.height <= title.y;
  };

  await expect(page.getByText("Move 1 of 20")).toBeVisible();
  for (const width of [390, 1280]) expect(await isAboveTheTitle(width), `while reading, at ${width}`).toBe(true);
  start();
  await isExplained(page);
  for (const width of [390, 1280]) expect(await isAboveTheTitle(width), `after, at ${width}`).toBe(true);
});

test("keeps every move on one line in the list", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-062")));
  await showMoves(page);

  for (const width of [900, 1280, 1492]) {
    await page.setViewportSize({ width, height: 800 });
    const heights = await page
      .locator(".move-list__move")
      .evaluateAll((moves) => moves.map((move) => move.getBoundingClientRect().height));
    expect(new Set(heights), `at ${width}`).toEqual(new Set([32]));
  }
});

test("fills every common window, with the chart under the board", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-031")));
  await isExplained(page);
  const boxOf = (selector) => page.locator(selector).boundingBox();

  for (const [width, height] of [
    [1280, 800],
    [1492, 1008],
    [1920, 970],
  ]) {
    await page.setViewportSize({ width, height });
    const [board, chart, story] = [await boxOf(".game__position"), await boxOf(".chart"), await boxOf(".game__story")];
    const size = `${width} by ${height}`;
    expect(chart.width, size).toEqual(board.width);
    expect(chart.y, size).toBeGreaterThan(board.y + board.height);
    expect(chart.y + chart.height / 2, size).toBeLessThan(height);
    expect(board.width, size).toBeGreaterThan(width * 0.3);
    expect(board.x + width - story.x - story.width, size).toBeLessThanOrEqual(Math.max(96, width - 1424));
  }
});

test("keeps the board in view beside the whole story", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(addressOf(gameCalled("chesscom-031")));
  await showMoves(page);
  await page.locator(".move-list__move").last().scrollIntoViewIfNeeded();
  await page.locator(".move-list__move").last().click();

  const board = await page.locator(".game__position .board").boundingBox();
  expect(board.y).toBeGreaterThanOrEqual(0);
  expect(board.y + board.height).toBeLessThanOrEqual(720);
});

test("brings the explanation into view when a key move is chosen", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(addressOf(gameCalled("chesscom-031")));
  const row = page.getByRole("button", { name: /13\.Qa4/ });
  await row.scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 300);

  await row.click();

  await expect(card(page).getByRole("button", { name: "Try it yourself" })).toBeInViewport();
  await expect(heading(page)).toBeInViewport();
});

test("goes to the place in the game where the chart is clicked", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-031")));
  const slider = page.getByRole("slider", { name: "Your chances" });
  await expect(slider).toBeVisible();
  const { width, height } = await page.locator(".chart").boundingBox();

  await page.locator(".chart").click({ position: { x: width / 2, y: height / 2 } });

  const [value, max] = [Number(await slider.inputValue()), Number(await slider.getAttribute("max"))];
  expect(Math.abs(value - max / 2)).toBeLessThanOrEqual(1);
});

test("uses the page's whole width for the list and the patterns", async ({ page }) => {
  await showGames(page, LISTED);
  const widthOf = async (selector) => Math.round((await page.locator(selector).first().boundingBox()).width);
  await expect(rows(page)).toHaveCount(LISTED.length);
  await everythingRead(page);

  const width = await widthOf(".header");
  expect(await widthOf(".patterns")).toEqual(width);
  expect(await widthOf(".game-row")).toEqual(width);
});

test("keeps the mistakes in one row on phones, so that a game shows without scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await showChesscomGames(page, READ);
  await rememberPlayer(page);
  await page.goto("/games");
  await everythingRead(page);

  const mistakes = page.locator(".pattern");
  expect(await mistakes.count()).toBeGreaterThan(1);
  const tops = await mistakes.evaluateAll((cards) => cards.map((card) => card.getBoundingClientRect().top));
  expect(new Set(tops).size).toEqual(1);
  const heading = await page.getByRole("heading", { name: "Your mistakes" }).boundingBox();
  expect((await mistakes.first().boundingBox()).x).toEqual(heading.x);
  await expect(rows(page).first()).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toEqual(390);
  await mistakes.last().click();
  await expect(mistakes.last()).toBeInViewport({ ratio: 0.99 });
});

const rememberReplays = (page) =>
  page.addInitScript(() => {
    const plies = Array.from({ length: 200 }, (_, ply) => ply);
    const keys = plies.flatMap((ply) => ["white", "black"].map((side) => `chesscom/1/${side}/${ply}`));
    const replays = Object.fromEntries(keys.map((key) => [key, { day: 0, result: "shown" }]));
    localStorage.setItem("practised", JSON.stringify(replays));
  });

async function keepsEveryGameInPlace(page, { ids, width, isDrawn = false, hasReplayed = false, style = {} }) {
  await page.setViewportSize({ width, height: 800 });
  await showChesscomGames(page, ids, { isDrawn });
  await rememberPlayer(page);
  if (hasReplayed) await rememberReplays(page);
  await page.addInitScript((look) => {
    window.tops = new Set();
    const note = () => {
      Object.assign(document.documentElement.style, look);
      const row = document.querySelector("a.game-row");
      if (row) window.tops.add(Math.round(row.getBoundingClientRect().top + window.scrollY));
      requestAnimationFrame(note);
    };
    requestAnimationFrame(note);
  }, style);
  const start = await holdEngine(page);
  await page.goto("/games");
  await expect(status(page)).toBeVisible();

  start();
  await everythingRead(page);
  if (!isDrawn) await expect(page.locator(".pattern__count").first()).toBeVisible();

  const tops = await page.evaluate(() => [...window.tops]);
  expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(1);
}

for (const [player, visit] of [
  ["one loss", { ids: ["chesscom-031"], width: 1280 }],
  ["one loss, in a wide font", { ids: ["chesscom-031"], width: 1000, style: { fontFamily: WIDEST_FONT } }],
  ["only a loss on the clock", { ids: ["chesscom-047"], width: 390 }],
  ["three kinds of mistakes", { ids: READ, width: 390 }],
  ["three kinds of mistakes", { ids: READ, width: 1024 }],
  ["a mistake to look at again", { ids: FOUR_KINDS, width: 390, hasReplayed: true }],
  ["someone behind on the clock", { ids: BEHIND_ON_THE_CLOCK, width: 390 }],
  ["someone behind on the clock", { ids: BEHIND_ON_THE_CLOCK, width: 1280 }],
  ["someone worse after the opening", { ids: WORSE_AFTER_THE_OPENING, width: 360 }],
  ["someone worse after the opening", { ids: WORSE_AFTER_THE_OPENING, width: 1280 }],
  ["draws only, worse after the opening", { ids: WORSE_AFTER_THE_OPENING, width: 375, isDrawn: true }],
]) {
  test(`keeps every game in its place while they're read, with ${player} at ${visit.width}px`, async ({ page }) => {
    await keepsEveryGameInPlace(page, visit);
  });
}

test("keeps the filters in place when Lichess's games change the heading above them", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await holdEngine(page);
  await showChesscomGames(page, READ);
  await showLichessGamesLate(page, BEHIND_ON_THE_CLOCK);
  await rememberPlayer(page, { chesscom: "somebody", lichess: "somebody" });
  await page.goto("/games");
  const filters = page.locator(".games__filters");
  await expect(rows(page).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Your mistakes" })).toBeVisible();
  const before = await filters.boundingBox();

  await expect(page.getByRole("heading", { name: "Your play" })).toBeVisible();

  expect((await filters.boundingBox()).y).toBe(before.y);
});

test("shows the whole of a pressed mistake when the player comes back to the list", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await rememberPlayer(page);
  await showChesscomGames(page, FOUR_KINDS);
  await page.goto("/games");
  await everythingRead(page);
  const last = page.locator("button.pattern").last();
  await last.click();
  await page.reload();
  await everythingRead(page);

  await expect(last).toHaveAttribute("aria-pressed", "true");
  await expect(last).toBeInViewport({ ratio: 1 });
});

test("draws the player's bar above the average's, each between its words and its number", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await rememberPlayer(page);
  await showChesscomGames(page, BEHIND_ON_THE_CLOCK);
  await page.goto("/games");
  const fact = page.getByRole("button", { name: /^Behind on the clock/ });
  await fact.click();

  const parts = await fact.locator(".pattern__measures > *").evaluateAll((all) =>
    all.map((part) => {
      const { left, right, top } = part.getBoundingClientRect();
      return { name: part.textContent || part.getAttribute("class"), left, right, top };
    }),
  );
  const [you, yours, count, cross, average, others, usual] = parts;
  for (const row of [
    [you, yours, count, cross],
    [average, others, usual],
  ]) {
    for (const [i, part] of row.slice(1).entries()) {
      expect(part.left, `${part.name} after ${row[i].name}`).toBeGreaterThan(row[i].right);
    }
  }
  expect(yours.right - yours.left).toBeGreaterThan(40);
  expect([others.left, others.right]).toEqual([yours.left, yours.right]);
  expect(others.top).toBeGreaterThan(yours.top);
});

test.describe("in Russian", () => {
  test.use({ locale: "ru-RU" });

  test("keeps every game in its place while they're read, with large text on a small phone", async ({ page }) => {
    await keepsEveryGameInPlace(page, { ids: FOUR_KINDS, width: 320, style: { fontSize: "125%" } });
  });

  test("keeps the bars and the numbers in the card with text at 200% on a small phone", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await rememberPlayer(page);
    await showChesscomGames(page, BEHIND_ON_THE_CLOCK);
    await page.goto("/games");
    await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
    const fact = page.locator("button.pattern").first();
    await fact.click();

    const { edge, parts } = await fact.evaluate((card) => ({
      edge: card.getBoundingClientRect().right,
      parts: Array.from(card.querySelectorAll(".pattern__measures > *"), (part) => {
        const { right, width } = part.getBoundingClientRect();
        return { isBar: part.matches(".pattern__bar"), right, width };
      }),
    }));

    for (const { right } of parts) expect(right).toBeLessThan(edge);
    const bars = parts.filter(({ isBar }) => isBar);
    expect(bars).toHaveLength(2);
    for (const { width } of bars) expect(width).toBeGreaterThan(150);
  });
});

test("keeps the mistakes in their place when one is pressed and has none to look at again", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await showChesscomGames(page, FOUR_KINDS);
  await rememberPlayer(page);
  await rememberReplays(page);
  await page.goto("/games");
  await everythingRead(page);
  const reminder = page.getByText("1 to look at again");
  await expect(reminder).toBeVisible();
  const mistakes = page.locator(".pattern");
  const top = async () => (await mistakes.first().boundingBox()).y;
  const before = await top();

  await mistakes.nth(1).click();

  await expect(reminder).toHaveCount(0);
  expect(await top()).toEqual(before);
});

for (const { language, locale } of [
  { language: "en", locale: "en-GB" },
  { language: "ru", locale: "ru-RU" },
]) {
  test.describe(`the mistakes in ${language}`, () => {
    test.use({ locale });

    test("have a title of one line and a tip of two at most, so that their row is no taller than it has to be", async ({
      page,
    }) => {
      await page.setViewportSize({ width: 390, height: 800 });
      await rememberPlayer(page);
      await showChesscomGames(page, ["chesscom-031", "chesscom-014"]);
      await page.goto("/games");
      await everythingRead(page);
      const { t } = createText(language);
      const mistakes = Object.entries(MISTAKE_TIPS).map(([kind, tip]) => [t(`pattern_${kind}`), t(tip), 2]);
      const facts = Object.keys(LANGUAGES[language].messages)
        .filter((name) => name.startsWith("fact_"))
        .map((name) => [t(name), t(name.replace("fact", "factWhat")), 1]);
      expect(facts.length).toBeGreaterThan(4);

      const tooLong = await page
        .locator(".pattern")
        .first()
        .evaluate(
          (card, { all, widestFont }) => {
            if (widestFont) document.documentElement.style.fontFamily = widestFont;
            const linesIn = (element, text) => {
              element.textContent = text;
              const range = document.createRange();
              range.selectNodeContents(element);
              return Math.round(
                range.getBoundingClientRect().height / parseFloat(getComputedStyle(element).lineHeight),
              );
            };
            const [title, tip] = ["b", ".pattern__advice"].map((part) => card.querySelector(part));
            return all.filter(([name, advice, most]) => linesIn(title, name) > 1 || linesIn(tip, advice) > most);
          },
          { all: [...mistakes, ...facts], widestFont: language === "ru" && WIDEST_FONT },
        );

      expect(tooLong).toEqual([]);
    });
  });
}

test("skips the grey mistakes with the keyboard, and brings one that's cut off into view", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await showChesscomGames(page, FOUR_KINDS);
  await rememberPlayer(page);
  const start = await holdEngine(page);
  await page.goto("/games");
  await expect(status(page)).toBeVisible();
  await page.getByRole("link", { name: "Change usernames" }).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Sort by")).toBeFocused();
  start();
  await everythingRead(page);
  const last = page.locator(".pattern").last();
  await expect(last).not.toBeInViewport({ ratio: 0.99 });

  await page.getByRole("link", { name: "Replay your mistakes" }).focus();
  for (let i = await page.locator(".pattern").count(); i > 0; i--) await page.keyboard.press("Tab");

  await expect(last).toBeFocused();
  await expect(last).toBeInViewport({ ratio: 0.99 });
});

test("shows a game on the first screen of a phone", async ({ page }) => {
  await showGamesOnPhone(page);
  await expect(rows(page).first().locator(".game-row__text > b")).toBeInViewport({ ratio: 0.5 });
});

test("fits opponents with long names", async ({ page }) => {
  await showChesscomGames(page, LISTED, { nameOf: (i) => `MAGNIFICENT_KNIGHT_WM_${i}` });
  await rememberPlayer(page);
  await page.goto("/games");
  await everythingRead(page);

  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `at ${width}`).toEqual(width);
  }
  await page.goto("/");
  await expect(page.locator(".example__words").last()).toContainText("MAGNIFICENT_KNIGHT_WM_");
  expect(await tooWide(page.locator(".example__words, .example__words *"))).toEqual([]);
});

test("shows an outline while the games load, with the rows where they'll be", async ({ page }) => {
  const release = Promise.withResolvers();
  await rememberPlayer(page);
  await page.route("https://api.chess.com/**", async (route) => {
    await release.promise;
    await route.fallback();
  });
  await page.goto("/games");
  await expect(page.getByRole("status")).toHaveText("Reading your games…");
  const topOf = async (locator) => Math.round((await locator.first().boundingBox()).y);
  const outline = await topOf(rows(page));

  await page.unrouteAll({ behavior: "ignoreErrors" });
  await showChesscomGames(page, LISTED);
  await page.reload();
  await expect(rows(page).first()).toContainText("Opponent0");

  expect(Math.abs((await topOf(rows(page))) - outline)).toBeLessThanOrEqual(1);
  release.resolve();
});

test("draws the home page's boards with equal squares", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".example")).toHaveCount(3);

  const uneven = await page.locator(".home .board").evaluateAll((boards) =>
    boards.filter((board) => {
      const heights = Array.from(board.querySelectorAll(".square"), (square) => square.getBoundingClientRect().height);
      return Math.max(...heights) - Math.min(...heights) > 0.5;
    }),
  );

  expect(uneven).toHaveLength(0);
});
