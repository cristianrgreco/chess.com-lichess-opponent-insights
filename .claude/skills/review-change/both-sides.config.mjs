import path from "node:path";
import site from "../../../site/vitest.config.js";

const SITE = path.resolve(import.meta.dirname, "../../../site");
const PARTS = 3;

const { test, resolve, plugins, ...settings } = site;

export default {
  ...settings,
  root: SITE,
  server: { fs: { allow: [path.resolve(SITE, "..")] } },
  test: {
    silent: false,
    projects: Array.from({ length: PARTS }, (_, part) => ({
      plugins,
      define: settings.define,
      resolve: {
        ...resolve,
        dedupe: [...resolve.dedupe, "react", "react-dom", "@testing-library/react"],
      },
      root: SITE,
      server: { fs: { allow: [path.resolve(SITE, "..")] } },
      test: {
        ...test,
        name: `part ${part + 1}`,
        setupFiles: path.join(SITE, "tests/setup.js"),
        include: [path.join(import.meta.dirname, "both-sides.test.jsx")],
        env: { PART: `${part}/${PARTS}` },
        testTimeout: 240_000,
      },
    })),
  },
};
