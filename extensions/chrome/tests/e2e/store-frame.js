const HEAD = 13;

const escape = (text) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");

function drawArrow([x1, y1, x2, y2, bend = 26]) {
  const [dx, dy] = [x2 - x1, y2 - y1];
  const length = Math.hypot(dx, dy);
  const [bendX, bendY] = [(x1 + x2) / 2 - (dy / length) * bend, (y1 + y2) / 2 + (dx / length) * bend];
  const angle = Math.atan2(y2 - bendY, x2 - bendX);
  const barb = (turn) => `${x2 - HEAD * Math.cos(angle + turn)} ${y2 - HEAD * Math.sin(angle + turn)}`;
  return `<path d="M${x1} ${y1}Q${bendX} ${bendY} ${x2} ${y2}M${barb(0.5)}L${x2} ${y2}L${barb(-0.5)}" />`;
}

const drawPicture = ({ src, x, y, width, height, from = 0 }) => `
  <div class="picture" style="left: ${x}px; top: ${y}px; width: ${width}px; height: ${height}px">
    <img src="${src}" alt="" style="margin-top: ${-from}px" />
  </div>`;

const drawNote = ({ text, x, right, y }) =>
  `<p class="note" style="${right ? `right: ${1280 - right}px` : `left: ${x}px`}; top: ${y}px">${escape(text)}</p>`;

export const drawFrame = ({ title, subtitle, titleWidth, pictures, notes = [] }) => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <style>
      * { box-sizing: border-box; margin: 0; }
      body {
        position: relative;
        width: 1280px;
        height: 800px;
        overflow: hidden;
        background: repeating-conic-gradient(#242220 0 25%, #1e1c1b 0 50%) 0 0 / 160px 160px;
        color: #fff;
        font-family: "Liberation Sans", Arial, Helvetica, sans-serif;
      }
      header { position: absolute; left: 56px; top: 48px; width: ${titleWidth}px; }
      h1 { font-size: 58px; line-height: 1.04; letter-spacing: -0.02em; }
      h1 em { color: #81b64c; font-style: normal; }
      header p { margin-top: 18px; color: #c9c7c3; font-size: 27px; line-height: 1.32; }
      .picture {
        position: absolute;
        overflow: hidden;
        border-radius: 14px;
        box-shadow: 0 18px 40px rgb(0 0 0 / 55%), 0 0 0 1px rgb(255 255 255 / 12%);
      }
      .picture img { display: block; width: 100%; }
      .note {
        position: absolute;
        border-radius: 10px;
        padding: 11px 16px;
        white-space: nowrap;
        background: #81b64c;
        color: #14210a;
        font-size: 24px;
        font-weight: 700;
        line-height: 1.2;
      }
      svg { position: absolute; inset: 0; }
      path { fill: none; stroke: #81b64c; stroke-width: 5; stroke-linecap: round; stroke-linejoin: round; }
    </style>
  </head>
  <body>
    <header>
      <h1>${title}</h1>
      ${subtitle ? `<p>${escape(subtitle)}</p>` : ""}
    </header>
    ${pictures.map(drawPicture).join("")}
    <svg width="1280" height="800">${notes.map(({ arrow }) => (arrow ? drawArrow(arrow) : "")).join("")}</svg>
    ${notes.map(drawNote).join("")}
  </body>
</html>`;
