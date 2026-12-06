// As Lichess's API names them. Correspondence and unlimited games aren't supported: they have no clock, or one
// measured in days
export const LICHESS_GAME_TYPES = new Set(["ultraBullet", "bullet", "blitz", "rapid", "classical"]);
// Daily games aren't supported: their clocks are measured in days
export const CHESSCOM_GAME_TYPES = new Set(["bullet", "blitz", "rapid"]);
