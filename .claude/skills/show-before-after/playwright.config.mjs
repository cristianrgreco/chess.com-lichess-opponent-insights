const { product, sides, folder, isQuick } = JSON.parse(process.env.BEFORE_AFTER);

const PLACES = {
  website: {
    computer: { viewport: { width: 1280, height: 800 } },
    phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  },
  extension: {
    chesscom: { viewport: { width: 1280, height: 720 } },
    lichess: { viewport: { width: 1280, height: 1000 } },
  },
};
const LOCALES = { en: "en-GB", ru: "ru-RU" };
const THEMES = ["dark", "light"];
const MOST_MS = 90_000;

const looks = Object.keys(PLACES[product]).flatMap((place) =>
  (isQuick ? THEMES.slice(0, 1) : THEMES).flatMap((theme) =>
    Object.keys(isQuick ? { en: LOCALES.en } : LOCALES).map((language) => ({ place, theme, language })),
  ),
);

export default {
  testDir: folder,
  testMatch: `${product}.spec.mjs`,
  outputDir: `${folder}/results-${product}`,
  fullyParallel: true,
  workers: 4,
  timeout: MOST_MS,
  expect: { timeout: 45_000 },
  reporter: "line",
  projects: sides.flatMap(({ name, build, address }, side) =>
    looks.map((look) => ({
      name: [name, ...Object.values(look)].join(", "),
      use: {
        ...PLACES[product][look.place],
        look: { ...look, side, build, folder: `${folder}/shots` },
        baseURL: address,
        colorScheme: look.theme,
        locale: LOCALES[look.language],
        timezoneId: "UTC",
        deviceScaleFactor: 2,
        contextOptions: { reducedMotion: "reduce" },
      },
    })),
  ),
};
