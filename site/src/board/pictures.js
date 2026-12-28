const PICTURES = import.meta.glob("./pieces/*.svg", { eager: true, query: "?inline", import: "default" });

export const pictureOf = (code) =>
  PICTURES[`./pieces/${code === code.toUpperCase() ? "w" : "b"}${code.toUpperCase()}.svg`];
