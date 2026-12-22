const USERNAME = "[data-test-element='user-tagline-username']";

export const readName = (document, place) =>
  document.querySelector(`.player-${place} ${USERNAME}`)?.textContent.trim() ?? null;
