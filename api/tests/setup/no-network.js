import nock from "nock";
import { timeouts } from "@/core/upstream.js";

const defaultTimeouts = { ...timeouts };

nock.disableNetConnect();

afterEach(() => {
  nock.cleanAll();
  vi.restoreAllMocks();
  Object.assign(timeouts, defaultTimeouts);
});
