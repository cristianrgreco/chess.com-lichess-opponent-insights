import nock from "nock";

// Tests must not depend on the network: any request not mocked with nock fails.
// Local addresses are allowed for containers started by Testcontainers.
nock.disableNetConnect();
nock.enableNetConnect((host) => /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host));

afterEach(() => {
  nock.cleanAll();
  vi.restoreAllMocks();
});
