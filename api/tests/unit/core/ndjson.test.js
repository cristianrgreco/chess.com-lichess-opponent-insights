import { parseNdjson } from "@/core/ndjson.js";

function streamOf(chunks) {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      chunks.forEach((chunk) => controller.enqueue(typeof chunk === "string" ? encoder.encode(chunk) : chunk));
      controller.close();
    },
  });
}

async function parse(...chunks) {
  const values = [];
  for await (const value of parseNdjson(streamOf(chunks))) {
    values.push(value);
  }
  return values;
}

test("should parse one value per line", async () => {
  expect(await parse('{"a":1}\n{"a":2}\n')).toEqual([{ a: 1 }, { a: 2 }]);
});

test("should parse lines split across chunks", async () => {
  expect(await parse('{"a":', '1}\n{"a"', ":2}", "\n")).toEqual([{ a: 1 }, { a: 2 }]);
});

test("should parse multi-byte characters split across chunks", async () => {
  const bytes = new TextEncoder().encode('{"name":"Ruy López"}\n');
  const splitAt = bytes.indexOf(0xc3) + 1;

  expect(await parse(bytes.slice(0, splitAt), bytes.slice(splitAt))).toEqual([{ name: "Ruy López" }]);
});

test("should parse a last line without a trailing newline", async () => {
  expect(await parse('{"a":1}\n{"a":2}')).toEqual([{ a: 1 }, { a: 2 }]);
});

test("should skip blank lines", async () => {
  expect(await parse('\n{"a":1}\n\n  \n{"a":2}\r\n\n')).toEqual([{ a: 1 }, { a: 2 }]);
});

test("should parse an empty stream", async () => {
  expect(await parse()).toEqual([]);
});

test("should fail on invalid JSON", async () => {
  await expect(parse('{"a":1}\nnot json\n')).rejects.toThrow(SyntaxError);
});
