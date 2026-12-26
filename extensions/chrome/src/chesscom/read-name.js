const USERNAME = "[data-test-element='user-tagline-username']";

export const readName = (document, place) =>
  document.querySelector(`.player-${place} ${USERNAME}`)?.textContent.trim() ?? null;

const isNameAt = (document, place, username) => readName(document, place)?.toLowerCase() === username.toLowerCase();

export function findPlaces(document, ownUsername) {
  const isKnown = ownUsername !== null && ["top", "bottom"].some((place) => isNameAt(document, place, ownUsername));
  const isFlipped = isKnown && !isNameAt(document, "bottom", ownUsername);
  return { isKnown, you: isFlipped ? "top" : "bottom", opponent: isFlipped ? "bottom" : "top" };
}
