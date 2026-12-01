/*
 * Chrome extension versions are 1-4 dot-separated integers (0-65535). Releases use MAJOR.MINOR.PATCH.
 */

export function parseVersion(version) {
  const parts = String(version).split(".");
  if (parts.length < 1 || parts.length > 4 || parts.some((part) => !/^(0|[1-9]\d{0,4})$/.test(part))) {
    throw new Error(`Invalid extension version: ${version}`);
  }
  const numbers = parts.map(Number);
  if (numbers.some((number) => number > 65535)) {
    throw new Error(`Invalid extension version: ${version}`);
  }
  return [...numbers, 0, 0, 0].slice(0, 3);
}

export function compareVersions(a, b) {
  const [x, y] = [parseVersion(a), parseVersion(b)];
  for (let i = 0; i < 3; i++) {
    if (x[i] !== y[i]) {
      return x[i] - y[i];
    }
  }
  return 0;
}

export function bumpPatch(version) {
  const [major, minor, patch] = parseVersion(version);
  return `${major}.${minor}.${patch + 1}`;
}

/**
 * The next version to release: one patch above the latest version the Chrome Web Store has (published or in review),
 * unless manifest.json has been bumped beyond that by hand (e.g. to 1.7.0 for a new feature).
 */
export function nextVersion(manifestVersion, storeVersions) {
  const latestStoreVersion = storeVersions.filter(Boolean).sort(compareVersions).at(-1);
  const [major, minor, patch] = parseVersion(manifestVersion);
  const normalisedManifestVersion = `${major}.${minor}.${patch}`;
  if (!latestStoreVersion) {
    return normalisedManifestVersion;
  }
  const candidate = bumpPatch(latestStoreVersion);
  return compareVersions(normalisedManifestVersion, candidate) > 0 ? normalisedManifestVersion : candidate;
}
