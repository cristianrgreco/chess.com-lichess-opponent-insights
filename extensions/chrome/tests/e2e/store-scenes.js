const picture = (name, style = "") => `<img src="/pictures/${name}.png" alt="" style="${style}" />`;
const light = (at, bright, middle, dark) =>
  `<div class="light" style="background: radial-gradient(900px 680px at ${at}, ${bright} 0, ${middle} 44%, ${dark} 79%)"></div>`;
const shown = (name, style, { move = 0 } = {}) =>
  `<div class="shown" style="${style}">${picture(name, `translate: 0 ${move}px`)}</div>`;

const FROM_THE_OPENINGS = -573;

export function createScenes(language, texts) {
  const words = ([headline, line], { width, lineWidth, place = "" }) => `
      <div class="words" style="${place}">
        <h1 style="max-width: ${width}px">${headline}</h1>
        <h2 style="max-width: ${lineWidth}px">${line}</h2>
      </div>`;
  const middle = "top: 50%; translate: 0 -50%";

  return {
    "1-opponent": `
      ${light("78% 30%", "#23766d", "#123634", "#0a1113")}
      ${words(texts.opponent, { width: 620, lineWidth: 560 })}
      ${shown("game", "left: 60px; top: 430px; width: 560px; padding: 0 14px; background: #302e2b")}
      ${shown("panel", "right: 50px; top: 54px; width: 560px")}`,

    "2-turning-point": `
      ${light("74% 70%", "#7c2a1a", "#28130f", "#0b0c0d")}
      ${words(texts.turningPoint, { width: 380, lineWidth: 370, place: middle })}
      ${shown("card", "right: 50px; top: 50%; translate: 0 -50%; width: 770px; padding: 16px; background: #1c1b19")}`,

    "3-try-again": `
      ${light("30% 82%", "#1c7a6f", "#103532", "#0a1012")}
      ${shown("answer", "left: 60px; top: 80px; width: 640px; z-index: 5")}
      ${words(texts.again, { width: 480, lineWidth: 480, place: "left: 740px; top: 80px" })}
      ${shown("answer-card", "right: 60px; bottom: 80px; width: 480px")}`,

    "4-habits": `
      ${light("74% 50%", "#8a3b27", "#2f1c18", "#0b1012")}
      ${words(texts.habits, { width: 480, lineWidth: 440, place: middle })}
      ${shown("habits", "right: 60px; top: 50%; translate: 0 -50%; width: 620px")}`,

    "5-both-sites": `
      ${light("50% 64%", "#8a6743", "#3a2b1d", "#0f0d0b")}
      ${words(texts.sites, { width: 1160, lineWidth: 1160 })}
      <div class="site" style="left: 60px">Chess.com</div>
      <div class="site" style="left: 655px">Lichess</div>
      ${shown("panel", "left: 60px; top: 262px; width: 565px; height: 508px; background: #262421", { move: FROM_THE_OPENINGS })}
      ${shown("results", "right: 60px; top: 262px; width: 565px")}`,
  };
}
