const BASE = '<rect x="8" y="32" width="24" height="5" rx="1.5" />';
const PIECES = {
  p: '<polygon points="15,32 17.5,18 22.5,18 25,32" /><circle cx="20" cy="13" r="6" />',
  r: '<polygon points="10,7 14.5,7 14.5,11 17.5,11 17.5,7 22.5,7 22.5,11 25.5,11 25.5,7 30,7 30,16 26,19 27,32 13,32 14,19 10,16" />',
  n: '<polygon points="12,32 18,23 10,25 7,20.5 14,11 14.5,5.5 18.5,8.5 26,11 30,19 29.5,32" /><circle cx="17" cy="14" r="0.8" />',
  b: '<polygon points="14.5,32 17,25 23,25 25.5,32" /><ellipse cx="20" cy="17.5" rx="7" ry="9.5" /><circle cx="20" cy="6" r="2.2" /><line x1="22.5" y1="12.5" x2="20" y2="18" />',
  q: '<polygon points="7,13 13.5,22 14,9 20,20 26,9 26.5,22 33,13 28.5,32 11.5,32" /><circle cx="7" cy="11" r="2" /><circle cx="14" cy="7" r="2" /><circle cx="26" cy="7" r="2" /><circle cx="33" cy="11" r="2" />',
  k: '<polygon points="18.5,3 21.5,3 21.5,5.5 24,5.5 24,8.5 21.5,8.5 21.5,14 18.5,14 18.5,8.5 16,8.5 16,5.5 18.5,5.5" /><polygon points="11.5,32 7.5,18.5 14.5,14 20,18 25.5,14 32.5,18.5 28.5,32" />',
};

const board = document.querySelector("[data-fen]");
const squares = Array.from(board.dataset.fen.replace(/\d/g, (empty) => " ".repeat(empty)).replaceAll("/", ""));
if (board.dataset.from === "black") {
  squares.reverse();
}

board.innerHTML = squares
  .map((piece, i) => {
    const shade = (Math.floor(i / 8) + i) % 2 ? "dark" : "light";
    const shape = PIECES[piece.toLowerCase()];
    const side = piece === piece.toUpperCase() ? "white" : "black";
    return `<i class="${shade}">${shape ? `<svg viewBox="0 0 40 40" class="${side}">${shape}${BASE}</svg>` : ""}</i>`;
  })
  .join("");
