const { product, folder, build, address, isQuick } = JSON.parse(process.env.CHECK_EVERYTHING);

const PHONE = { isMobile: true, hasTouch: true };
const PLACES = {
  website: {
    computer: { viewport: { width: 1280, height: 800 } },
    phone: { viewport: { width: 390, height: 664 }, ...PHONE },
    "wide screen": { viewport: { width: 1920, height: 1080 } },
    "small phone": { viewport: { width: 320, height: 568 }, ...PHONE },
    "phone held sideways": { viewport: { width: 844, height: 390 }, ...PHONE },
    tablet: { viewport: { width: 768, height: 1024 }, ...PHONE },
  },
  extension: {
    chesscom: { viewport: { width: 1280, height: 720 } },
    lichess: { viewport: { width: 1280, height: 1000 } },
    "chesscom in a tall window": { viewport: { width: 1920, height: 945 } },
    "lichess in a narrow column": { viewport: { width: 1280, height: 1000 } },
  },
};
const LOCALES = { en: "en-GB", ru: "ru-RU" };
const USUAL_PLACES = 2;

const looks = Object.keys(PLACES[product])
  .slice(0, isQuick ? USUAL_PLACES : undefined)
  .flatMap((place, i) => {
    const isUsual = i < USUAL_PLACES;
    const themes = isUsual && !isQuick ? ["dark", "light"] : ["dark"];
    return themes.flatMap((theme) =>
      Object.keys(LOCALES)
        .slice(0, isQuick ? 1 : undefined)
        .map((language) => ({ place, theme, language })),
    );
  });

export default {
  testDir: import.meta.dirname,
  testMatch: `${product}.spec.mjs`,
  outputDir: `${folder}/results-${product}`,
  fullyParallel: true,
  workers: 4,
  timeout: 120_000,
  expect: { timeout: 45_000 },
  reporter: "line",
  projects: looks.map((look) => ({
    name: Object.values(look).join(", "),
    use: {
      ...PLACES[product][look.place],
      look: { ...look, build, folder: `${folder}/pictures` },
      baseURL: address,
      colorScheme: look.theme,
      locale: LOCALES[look.language],
      timezoneId: "UTC",
      deviceScaleFactor: 2,
      contextOptions: { reducedMotion: "reduce" },
    },
  })),
};
