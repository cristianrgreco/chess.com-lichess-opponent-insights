import { findKnownColours, readBoardColours } from "@/postgame/read-board-colours.js";
import { createStorageArea } from "../chrome-storage.js";

const PICTURES = {
  "https://assets.example/blue.svg": [
    [217, 224, 230],
    [49, 89, 145],
  ],
  "https://assets.example/brown.png": [
    [240, 217, 181],
    [181, 136, 99],
  ],
};
const [BLUE, BROWN] = Object.keys(PICTURES);
const SQUARE = 100;
const usualGetComputedStyle = getComputedStyle;

let loaded;

const showBoard = (address) => {
  document.body.innerHTML = `<wc-chess-board style="background-image: url(${address})" />`;
};

beforeEach(() => {
  loaded = [];
  vi.stubGlobal("chrome", { ...chrome, storage: { session: createStorageArea() } });
  vi.stubGlobal(
    "Image",
    class {
      naturalWidth = SQUARE * 8;
      decode = async () => void loaded.push(this.src);
    },
  );
  vi.stubGlobal(
    "OffscreenCanvas",
    class {
      getContext() {
        let colour;
        return {
          drawImage: ({ src }, x) => (colour = PICTURES[src][Math.floor(x / SQUARE)]),
          getImageData: () => ({ data: [...colour, 255] }),
        };
      }
    },
  );
});

test("knows the colours of a board whose picture it has read, and of one without a picture", async () => {
  showBoard(BLUE);
  expect(await findKnownColours("chesscom")).toBeNull();
  const colours = await readBoardColours("chesscom");
  expect(await findKnownColours("chesscom")).toMatchObject({ colours });

  showBoard(BROWN);
  expect(await findKnownColours("chesscom")).toBeNull();

  document.body.innerHTML = "";
  expect(await findKnownColours("chesscom")).toEqual({ colours: null });
});

test("knows the board of each site, for players who use both", async () => {
  showBoard(BLUE);
  await readBoardColours("chesscom");
  document.body.innerHTML = "<cg-board></cg-board>";
  vi.stubGlobal("getComputedStyle", () => ({ backgroundImage: `url("${BROWN}")` }));
  await readBoardColours("lichess");
  expect(await findKnownColours("lichess")).not.toBeNull();
  vi.stubGlobal("getComputedStyle", usualGetComputedStyle);

  showBoard(BLUE);
  expect(await findKnownColours("chesscom")).not.toBeNull();
});

test("loads the board's picture once, and again when the player chooses another board", async () => {
  showBoard(BLUE);
  expect(await readBoardColours("chesscom")).toEqual(["#d9e0e6", "#315991"]);
  expect(await readBoardColours("chesscom")).toEqual(["#d9e0e6", "#315991"]);
  expect(loaded).toEqual([BLUE]);

  showBoard(BROWN);
  expect(await readBoardColours("chesscom")).toEqual(["#f0d9b5", "#b58863"]);
  expect(loaded).toEqual([BLUE, BROWN]);
});
