const IN_A_RUSH = 3;
const SHORTEST_TO_THINK = 180;
const SHARE_LEFT = 0.1;
export const TIME_TO_THINK = 60;

export const isQuick = ({ spent }) => spent !== null && spent <= IN_A_RUSH;
export const isLongEnoughToThink = ({ initial }) => initial >= SHORTEST_TO_THINK;
export const hadTime = ({ initial }, { clock, spent }) => clock + spent >= SHARE_LEFT * initial;

export const isHasty = (game, move) =>
  isLongEnoughToThink(game) && isQuick(move) && hadTime(game, move) && move.clock >= TIME_TO_THINK;
