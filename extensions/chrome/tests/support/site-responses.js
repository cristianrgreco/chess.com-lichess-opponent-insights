const ENDINGS = [
  ["mateRate", "mate"],
  ["resignRate", "resign"],
  ["outOfTimeRate", "outOfTime"],
];
const LICHESS_STATUSES = { mate: "mate", resign: "resign", outOfTime: "outoftime", other: "timeout", draw: "draw" };
const CHESSCOM_RESULTS = { mate: "checkmated", resign: "resigned", outOfTime: "timeout", other: "abandoned" };
const FIRST_END_TIME = Date.UTC(2026, 11, 1) / 1000;
const RIVAL = "Rival";

const CHESSCOM_GAME_TYPES = ["bullet", "blitz", "rapid", "daily"];
const COLOURS = ["white", "black"];

export function siteResponse(url, analytics) {
  const { hostname, pathname, searchParams } = new URL(url);
  const route = (pattern) => pathname.match(pattern)?.slice(1).map(decodeURIComponent);

  if (hostname === "lichess.org") {
    const [opponent] = route(/^\/api\/games\/user\/([^/]+)$/) ?? [];
    if (opponent) {
      const gameType = searchParams.get("perfType");
      const colour = searchParams.get("color");
      const { games } = lichessResponses(analytics, { opponent, gameType, colour });
      return { contentType: "application/x-ndjson", body: games.map((game) => JSON.stringify(game)).join("\n") };
    }
    if (route(/^\/api\/user\/[^/]+\/perf\/\w+$/)) {
      return json(lichessPerf(analytics.performance));
    }
    if (route(/^\/api\/user\/[^/]+\/rating-history$/)) {
      return json(lichessRatingHistory(analytics.latestPuzzleRating));
    }
  }

  if (hostname === "api.chess.com") {
    const [opponent, resource] = route(/^\/pub\/player\/([^/]+)\/(stats|games\/archives|games\/\d{4}\/\d{2})$/) ?? [];
    if (opponent) {
      const { stats, archives, archive } = chesscomResponses(analytics, { opponent });
      return json(resource === "stats" ? stats : resource === "games/archives" ? archives : archive);
    }
  }

  return { status: 404, ...json({ message: "Not found" }) };
}

export function lichessResponses(analytics, { opponent, gameType, colour }) {
  const rival = otherColour(colour);
  const games = describeGames(analytics).map((game, i) => {
    const { initial, increment, clocks } = clocksOf(game.moveTimes);
    return {
      id: `game${i}`,
      rated: true,
      variant: "standard",
      speed: gameType,
      perf: gameType,
      status: LICHESS_STATUSES[game.ending],
      ...(game.result !== "draw" && { winner: game.result === "win" ? colour : rival }),
      players: {
        [colour]: {
          user: { name: opponent },
          ...(game.accuracy !== undefined && { analysis: { accuracy: game.accuracy } }),
        },
        [rival]: { user: { name: RIVAL } },
      },
      opening: { name: game.opening },
      ...(clocks && {
        clocks: bothPlayers(clocks).map((seconds) => Math.round(seconds * 100)),
        clock: { initial, increment, totalTime: initial + 40 * increment },
      }),
    };
  });

  return {
    games,
    perf: lichessPerf(analytics.performance),
    ratingHistory: lichessRatingHistory(analytics.latestPuzzleRating),
  };
}

export function chesscomResponses(analytics, { opponent }) {
  const games = describeGames(analytics);
  const otherLosses = games.filter((game) => game.result === "lose" && game.ending === "other").length;
  const disconnects = Math.min(otherLosses, disconnectsAmong(games.length, analytics.performance));

  const archiveGames = CHESSCOM_GAME_TYPES.flatMap((gameType) =>
    COLOURS.flatMap((colour) => {
      let disconnected = 0;
      return games.map((game, i) => {
        const lostOnDisconnect = game.result === "lose" && game.ending === "other" && disconnected++ < disconnects;
        return chesscomGame(game, i, games.length, { opponent, gameType, colour, lostOnDisconnect });
      });
    }),
  );

  return {
    archives: { archives: [`https://api.chess.com/pub/player/${opponent.toLowerCase()}/games/2026/12`] },
    archive: { games: archiveGames.sort((a, b) => a.end_time - b.end_time) },
    stats: chesscomStats(analytics),
  };
}

function chesscomGame(game, i, numberOfGames, { opponent, gameType, colour, lostOnDisconnect }) {
  const rival = otherColour(colour);
  const { initial, increment, clocks } = clocksOf(game.moveTimes);
  const reason = CHESSCOM_RESULTS[game.ending];
  const results = {
    win: { [colour]: "win", [rival]: reason },
    lose: { [colour]: lostOnDisconnect ? "abandoned" : game.ending === "other" ? "lose" : reason, [rival]: "win" },
    draw: { [colour]: "agreed", [rival]: "agreed" },
  }[game.result];

  return {
    url: `https://www.chess.com/game/live/${gameType}-${colour}-${i}`,
    rules: "chess",
    time_class: gameType,
    time_control: increment ? `${initial}+${increment}` : `${initial}`,
    end_time: FIRST_END_TIME + (numberOfGames - i) * 600,
    eco: `https://www.chess.com/openings/${game.opening.replaceAll(" ", "-")}`,
    pgn: clocks ? pgnWithClocks(bothPlayers(clocks)) : "1. e4 e5 *",
    [colour]: { username: opponent, rating: 1500, result: results[colour] },
    [rival]: { username: RIVAL, rating: 1500, result: results[rival] },
  };
}

function describeGames({ games }) {
  const results = games.results ?? ["win", "draw", "lose"].flatMap((result) => repeat(totalOf(games, result), result));
  const openings = Object.fromEntries(
    ["win", "draw", "lose"].map((result) => [
      result,
      games.openings.flatMap((opening) => repeat(opening.insights.totals[result], opening)),
    ]),
  );
  const endings = {
    win: endingsOf(games.stats.win, count(results, "win")),
    lose: endingsOf(games.stats.lose, count(results, "lose")),
    draw: repeat(count(results, "draw"), "draw"),
  };

  return results.map((result, i) => {
    const opening = openings[result].shift();
    if (!opening) {
      throw new Error(`The openings have fewer ${result}s than the results`);
    }
    return {
      result,
      ending: endings[result].shift(),
      opening: opening.name,
      accuracy: opening.insights.accuracy,
      moveTimes: games.moveTimes[i],
    };
  });
}

function endingsOf(rates, games) {
  const endings = ENDINGS.flatMap(([rate, ending]) => repeat(Math.round((rates?.[rate] ?? 0) * games), ending));
  if (endings.length > games) {
    throw new Error(`The rates add up to more than ${games} games`);
  }
  return [...endings, ...repeat(games - endings.length, "other")];
}

function clocksOf(moveTimes) {
  if (!moveTimes?.length) {
    return { initial: 180, increment: 0, clocks: null };
  }
  const increments = moveTimes
    .slice(0, -1)
    .map(([left, taken], i) => taken > 0 && roundToHundredths(taken - left + moveTimes[i + 1][0]))
    .filter((value) => value !== false);
  const increment = increments[0] ?? 0;
  if (increments.some((value) => Math.abs(value - increment) > 0.011)) {
    throw new Error(`Move times that no single increment explains: ${JSON.stringify(moveTimes)}`);
  }
  const [lastLeft, lastTaken] = moveTimes.at(-1);
  return {
    initial: Math.round(moveTimes[0][0]),
    increment,
    clocks: [...moveTimes.map(([left]) => left), roundToHundredths(lastLeft - lastTaken + increment)],
  };
}

function bothPlayers(clocks) {
  return clocks.flatMap((seconds) => [seconds, seconds]);
}

function pgnWithClocks(clocks) {
  return clocks
    .map((seconds, ply) => `${ply % 2 === 0 ? `${ply / 2 + 1}. ` : ""}e4 {[%clk ${clock(seconds)}]}`)
    .join(" ");
}

function clock(seconds) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = roundToHundredths(seconds - hours * 3600 - minutes * 60);
  return `${hours}:${String(minutes).padStart(2, "0")}:${rest.toFixed(2).padStart(5, "0")}`;
}

function lichessPerf(performance) {
  return {
    perf: { glicko: { rating: performance.currentRating } },
    stat: {
      lowest:
        performance.lowestRating == null
          ? undefined
          : { int: performance.lowestRating, at: performance.lowestRatingDateTime },
      highest:
        performance.highestRating == null
          ? undefined
          : { int: performance.highestRating, at: performance.highestRatingDateTime },
      count: { all: performance.totalNumberOfGames, disconnects: performance.totalNumberOfDisconnects },
    },
  };
}

function lichessRatingHistory(puzzleRating) {
  if (!puzzleRating) {
    return [];
  }
  const date = new Date(puzzleRating.date);
  return [
    { name: "Puzzles", points: [[date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), puzzleRating.value]] },
  ];
}

function chesscomStats({ performance, latestPuzzleRating }, gameTypes = CHESSCOM_GAME_TYPES) {
  const { currentRating, lowestRating, highestRating, highestRatingDateTime } = performance;
  const record =
    currentRating == null
      ? undefined
      : {
          last: { rating: currentRating, rd: currentRating - (lowestRating ?? currentRating), date: FIRST_END_TIME },
          ...(highestRating != null && { best: { rating: highestRating, date: toEpoch(highestRatingDateTime) } }),
        };
  return {
    ...Object.fromEntries(gameTypes.map((gameType) => [`chess_${gameType}`, record])),
    ...(latestPuzzleRating && {
      tactics: { highest: { rating: latestPuzzleRating.value, date: toEpoch(latestPuzzleRating.date) } },
    }),
  };
}

function disconnectsAmong(numberOfGames, { totalNumberOfDisconnects = 0, totalNumberOfGames }) {
  return totalNumberOfGames && totalNumberOfGames !== numberOfGames
    ? Math.round((totalNumberOfDisconnects / totalNumberOfGames) * numberOfGames)
    : totalNumberOfDisconnects;
}

const otherColour = (colour) => (colour === "white" ? "black" : "white");
const repeat = (times, value) => Array.from({ length: times }, () => value);
const count = (values, value) => values.filter((each) => each === value).length;
const totalOf = (games, result) => games.openings.reduce((sum, opening) => sum + opening.insights.totals[result], 0);
const roundToHundredths = (value) => Math.round(value * 100) / 100;
const json = (body) => ({ contentType: "application/json", body: JSON.stringify(body) });
const toEpoch = (date) => (date ? Math.round(Date.parse(date) / 1000) : FIRST_END_TIME);
