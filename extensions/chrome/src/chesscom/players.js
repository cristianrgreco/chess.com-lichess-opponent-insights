const USERNAME = "[data-test-element='user-tagline-username'], .user-tagline-compact-username";
const NAMES_CHANGING = ".player-playerContent.v-leave-active";

export function readPlayers(document) {
  const top = readPlayer(document, "top");
  const bottom = readPlayer(document, "bottom");
  if (!top || !bottom || document.querySelector(NAMES_CHANGING)) return null;

  const { caUsername } = document.documentElement.dataset;
  const isYou = ({ name }) => name.toLowerCase() === caUsername?.toLowerCase();
  const [you, opponent] = isYou(top) ? [top, bottom] : [bottom, top];
  return { you, opponent, isYourGame: isYou(you) };
}

function readPlayer(document, place) {
  const element = document.querySelector(`.player-${place}`);
  const name = element?.querySelector(USERNAME)?.textContent.trim();
  const side = ["white", "black"].find((colour) => element?.querySelector(`.clock-component.clock-${colour}`));
  return name && side ? { element, name, side } : null;
}
