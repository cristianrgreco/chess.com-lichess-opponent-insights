const LEANING_LEFT = "perspective(2400px) rotateY(-13deg) rotateX(3deg)";
const HEADLINE_TOP = 54;
const LINE = { en: 73, ru: 59 };
const AFTER_HEADLINE = { en: 21, ru: 28 };
const HABITS = [1, 2, 3, 4];

const picture = (name) => `<img src="/pictures/${name}.png" alt="" />`;
const light = (at, bright, middle, dark) =>
  `<div class="light" style="background: radial-gradient(900px 680px at ${at}, ${bright} 0, ${middle} 44%, ${dark} 79%)"></div>`;
const shade = (...gradients) => `<div class="shade" style="background: ${gradients.join(", ")}"></div>`;
const upright = (name, style, transform = LEANING_LEFT) =>
  `<div class="upright" style="transform: ${transform}; ${style}">${picture(name)}</div>`;
const lifted = (name, style) =>
  `<div class="lifted" style="transform: ${LEANING_LEFT}; ${style}">${picture(name)}</div>`;

const glowingMove = ([x1, y1], [x2, y2], colour) => `
  <svg class="glow" viewBox="0 0 8 8"><path d="M${x1} ${y1}L${x2} ${y2}" stroke="${colour}" /></svg>`;

export function createScenes(language, texts) {
  const words = ([headline, line], { lines, width, lineWidth }) => {
    const top = HEADLINE_TOP + lines * LINE[language] + AFTER_HEADLINE[language];
    return `
      <h1 style="width: ${width}px">${headline}</h1>
      <h2 style="top: ${top}px; width: ${lineWidth}px">${line}</h2>`;
  };

  return {
    "1-panel": `
      ${light("80% 30%", "#23766d", "#123634", "#0a1113")}
      <div class="board" style="left: -240px; top: 250px; width: 1060px; transform: perspective(1500px) rotateX(58deg) rotateZ(-28deg); filter: brightness(0.8) saturate(0.8)">${picture("board")}</div>
      ${shade("linear-gradient(180deg, #0a1113 30%, rgb(10 17 19 / 50%) 58%, transparent 90%)", "linear-gradient(90deg, transparent 40%, rgb(10 17 19 / 55%) 66%)")}
      ${words(texts.panel, { lines: { en: 3, ru: 2 }[language], width: 720, lineWidth: 520 })}
      ${upright("panel", "right: 40px; top: 30px; width: 474px")}
      ${["strong-opening", "time-trouble", "slowest"]
        .map((name, i) =>
          lifted(name, `left: ${64 + i * 30}px; top: ${430 + i * 106}px; width: 660px; padding: 20px 26px`),
        )
        .join("")}`,

    "2-turning-point": `
      ${light("26% 86%", "#7c2a1a", "#28130f", "#0b0c0d")}
      <div class="board" style="left: -190px; top: 170px; width: 1080px; transform: perspective(1500px) rotateX(48deg) rotateZ(-16deg)">${picture("position")}${glowingMove([5.1, 0.95], [1.7, 4.35], "#ff4a2a")}</div>
      ${shade("linear-gradient(180deg, #0b0c0d 14%, rgb(11 12 13 / 72%) 36%, transparent 62%)", "linear-gradient(90deg, transparent 46%, rgb(11 12 13 / 85%) 82%)")}
      ${words(texts.turningPoint, { lines: 2, width: 760, lineWidth: 500 })}
      ${upright("card", "right: 52px; top: 238px; width: 566px")}`,

    "3-play-again": `
      ${light("30% 82%", "#1c7a6f", "#103532", "#0a1012")}
      <div class="board" style="left: 60px; top: 0; width: 1040px; transform: perspective(1500px) rotateX(50deg) rotateZ(-14deg)">${picture("better-move")}${glowingMove([0.85, 4.32], [2.35, 3.57], "#28ffdc")}</div>
      ${shade("linear-gradient(180deg, #0a1012 12%, rgb(10 16 18 / 70%) 32%, transparent 58%)", "linear-gradient(90deg, transparent 46%, rgb(10 16 18 / 80%) 84%)")}
      ${words(texts.again, { lines: 1, width: 1100, lineWidth: 700 })}
      ${upright("solved", "right: -90px; top: 216px; width: 720px")}
      ${lifted("solved-card", "left: 600px; top: 556px; width: 620px")}`,

    "4-habits": `
      ${light("56% 62%", "#8a3b27", "#2f1c18", "#0b1012")}
      ${words(texts.habits, { lines: 2, width: 900, lineWidth: 800 })}
      <div class="habits">${HABITS.map((habit) => `<div>${picture(`habit-${habit}`)}</div>`).join("")}</div>`,

    "5-lichess": `
      ${light("50% 60%", "#8a6743", "#3a2b1d", "#0f0d0b")}
      <div class="board" style="left: 40px; top: 150px; width: 1200px; transform: perspective(1200px) rotateX(70deg); filter: brightness(0.34) saturate(0.8)">${picture("position")}</div>
      ${words(texts.lichess, { lines: 1, width: 1100, lineWidth: 1100 })}
      ${upright("openings", "left: 22px; top: 300px; width: 424px; filter: brightness(0.88)", "perspective(1500px) rotateY(24deg)")}
      ${upright("clock", "right: 22px; top: 300px; width: 424px; filter: brightness(0.88)", "perspective(1500px) rotateY(-24deg)")}
      ${upright("results", "z-index: 5; left: 410px; top: 262px; width: 460px", "none")}`,
  };
}
