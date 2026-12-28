import { fetchAccuracy } from "@/core/lichess/fetch-accuracy.js";

let id = 0;
const analysedAs = (colour, accuracies) =>
  accuracies.map((accuracy) => {
    const player = { user: { id: "opponent" }, analysis: { accuracy } };
    return { id: `game-${id++}`, players: { white: {}, black: {}, [colour]: player } };
  });
const lots = (number, accuracy) => Array(number).fill(accuracy);

async function accuracyFrom(latestGames, ...answers) {
  const asked = [];
  const fetchAnalysedGames = async (filters) => {
    asked.push(filters);
    return answers.shift() ?? [];
  };
  const accuracy = await fetchAccuracy(fetchAnalysedGames, latestGames, "Opponent", "white");
  return { accuracy, asked };
}

test.each([
  ["this colour", [], [analysedAs("black", lots(15, 50)), analysedAs("white", lots(5, 80))], 15, 60, "white"],
  [
    "this colour, though there is only one,",
    [],
    [analysedAs("black", lots(15, 50)), analysedAs("white", [80])],
    15,
    52,
    "white",
  ],
  [
    "the other colour",
    analysedAs("white", lots(4, 80)),
    [analysedAs("white", lots(11, 80)), analysedAs("black", lots(5, 50))],
    11,
    70,
    "black",
  ],
])(
  "should ask for %s when their latest analysed games are all of one",
  async (_, latestGames, answers, max, average, color) => {
    const { accuracy, asked } = await accuracyFrom(latestGames, ...answers);

    expect(asked).toEqual([{ max }, { max: 5, color }]);
    expect(accuracy).toEqual({ average, numberOfGames: 15 });
  },
);

test("should keep the games of one colour when there are none of the other", async () => {
  const { accuracy, asked } = await accuracyFrom([], analysedAs("black", lots(15, 50)), []);

  expect(asked).toHaveLength(2);
  expect(accuracy).toEqual({ average: 50, numberOfGames: 15 });
});

test.each([
  ["Lichess sent every analysed game there is", [], analysedAs("black", lots(14, 50))],
  ["both colours are there", analysedAs("white", [80]), analysedAs("black", lots(14, 50))],
  ["the games had enough of this colour", analysedAs("white", lots(15, 80)), analysedAs("black", lots(5, 50))],
])("should ask only once when %s", async (_, latestGames, answer) => {
  const { asked } = await accuracyFrom(latestGames, answer);

  expect(asked).toHaveLength(1);
});
