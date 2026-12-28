const NEWER_THAN_CHROME_109 = [
  [Array, ["fromAsync"]],
  [Array.prototype, ["toReversed", "toSorted", "toSpliced", "with"]],
  [globalThis.AbortSignal, ["any"]],
  [globalThis.Blob?.prototype, ["bytes"]],
  [Iterator, ["concat", "from"]],
  [
    Iterator.prototype,
    ["drop", "every", "filter", "find", "flatMap", "forEach", "map", "reduce", "some", "take", "toArray"],
  ],
  [Map, ["groupBy"]],
  [Map.prototype, ["getOrInsert", "getOrInsertComputed"]],
  [Object, ["groupBy"]],
  [Promise, ["try"]],
  [RegExp, ["escape"]],
  [globalThis.Response?.prototype, ["bytes"]],
  [Set.prototype, ["difference", "intersection", "isDisjointFrom", "isSubsetOf", "isSupersetOf"]],
  [Set.prototype, ["symmetricDifference", "union"]],
  [String.prototype, ["isWellFormed", "toWellFormed"]],
  [Uint8Array, ["fromBase64", "fromHex"]],
  [Uint8Array.prototype, ["setFromBase64", "setFromHex", "toBase64", "toHex"]],
  [globalThis.URL, ["canParse", "parse"]],
  [globalThis.URLSearchParams?.prototype, ["size"]],
  [globalThis, ["Float16Array", "Temporal", "URLPattern"]],
];

const isBrowser = Boolean(globalThis.document);
for (const [owner, names] of isBrowser ? NEWER_THAN_CHROME_109 : []) {
  for (const name of names) if (owner) delete owner[name];
}
