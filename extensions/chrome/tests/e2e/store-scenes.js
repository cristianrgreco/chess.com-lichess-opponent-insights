const HEADLINE_TOP = 54;
const LINE = { en: 73, ru: 59 };
const AFTER_HEADLINE = { en: 21, ru: 28 };
const HABITS = [1, 2, 3, 4];

const picture = (name) => `<img src="/pictures/${name}.png" alt="" />`;
const light = (at, bright, middle, dark) =>
  `<div class="light" style="background: radial-gradient(900px 680px at ${at}, ${bright} 0, ${middle} 44%, ${dark} 79%)"></div>`;
const shown = (name, style) => `<div class="shown" style="${style}">${picture(name)}</div>`;
const lifted = (name, style) => `<div class="lifted" style="${style}">${picture(name)}</div>`;

export function createScenes(language, texts) {
  const words = ([headline, line], { lines, width, lineWidth }) => {
    const top = HEADLINE_TOP + lines * LINE[language] + AFTER_HEADLINE[language];
    return `
      <h1 style="width: ${width}px">${headline}</h1>
      <h2 style="top: ${top}px; width: ${lineWidth}px">${line}</h2>`;
  };

  return {
    "1-panel": `
      ${light("78% 30%", "#23766d", "#123634", "#0a1113")}
      ${words(texts.panel, { lines: { en: 3, ru: 2 }[language], width: 720, lineWidth: 520 })}
      ${shown("panel", "right: 60px; top: 40px; width: 460px")}
      ${["strong-opening", "time-trouble", "slowest"]
        .map((name, i) => lifted(name, `left: 60px; top: ${452 + i * 100}px; width: 640px; padding: 20px 26px`))
        .join("")}`,

    "2-turning-point": `
      ${light("74% 70%", "#7c2a1a", "#28130f", "#0b0c0d")}
      ${words(texts.turningPoint, { lines: 2, width: 640, lineWidth: 520 })}
      ${shown("card", "right: 60px; top: 236px; width: 600px")}`,

    "3-play-again": `
      ${light("30% 82%", "#1c7a6f", "#103532", "#0a1012")}
      ${words(texts.again, { lines: 1, width: 1100, lineWidth: 700 })}
      ${shown("solved", "right: -120px; top: 236px; width: 780px")}
      ${lifted("solved-card", "left: 60px; top: 430px; width: 660px")}`,

    "4-habits": `
      ${light("56% 62%", "#8a3b27", "#2f1c18", "#0b1012")}
      ${words(texts.habits, { lines: 2, width: 900, lineWidth: 800 })}
      <div class="habits">${HABITS.map((habit) => `<div>${picture(`habit-${habit}`)}</div>`).join("")}</div>`,

    "5-lichess": `
      ${light("50% 64%", "#8a6743", "#3a2b1d", "#0f0d0b")}
      ${words(texts.lichess, { lines: 1, width: 1100, lineWidth: 1100 })}
      ${shown("openings", "left: 60px; top: 300px; width: 400px; filter: brightness(0.8)")}
      ${shown("clock", "right: 60px; top: 300px; width: 400px; filter: brightness(0.8)")}
      ${shown("results", "z-index: 5; left: 410px; top: 250px; width: 460px")}`,
  };
}
