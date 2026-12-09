import nock from "nock";

nock.disableNetConnect();
nock.enableNetConnect((host) => /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host));

afterEach(() => {
  nock.cleanAll();
  vi.restoreAllMocks();
});
