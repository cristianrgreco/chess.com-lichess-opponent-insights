/**
 * Parses a stream of newline-delimited JSON (e.g. a `fetch` response body), yielding one value per
 * non-blank line. Handles lines split across chunks and a final line without a trailing newline.
 */
export async function* parseNdjson(stream) {
  let buffer = "";

  for await (const chunk of stream.pipeThrough(new TextDecoderStream())) {
    buffer += chunk;
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines) {
      if (line.trim()) {
        yield JSON.parse(line);
      }
    }
  }

  if (buffer.trim()) {
    yield JSON.parse(buffer);
  }
}
