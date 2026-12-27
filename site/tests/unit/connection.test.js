import { isConnectionFast } from "@/library/connection.js";

const file = (transferSize, ms) => ({ transferSize, responseStart: 100, responseEnd: 100 + ms });

afterEach(() => vi.restoreAllMocks());

test.each([
  ["slow 4G", [file(153_000, 800)], false],
  ["a home connection", [file(153_000, 130)], true],
  ["an instant answer", [file(153_000, 0)], true],
  ["only small files, which arrive at once on any line", [file(8000, 1), file(1100, 0)], false],
  ["files from the browser's cache", [file(0, 1)], false],
  ["nothing", [], false],
])("judges the connection by what the page has downloaded: %s", (_, files, isFast) => {
  performance.getEntriesByType = vi.fn(() => files);

  expect(isConnectionFast()).toBe(isFast);
});
