// The names of all sound files in assets/sounds/ (made by tools/make-sounds.cjs).
// A plain list with no app imports, so tests and the timing code can use it.
export const SOUND_NAMES = [
  'turn1', 'turn2', 'turn3', 'turn4', 'turn5', 'turn6', 'check',
  'right0', 'right1', 'right2', 'right3', 'right4', 'right5', 'right6', 'right7', 'right8', 'right9',
  'right10', 'right11', 'right12', 'right13',
  'wrong', 'perfect', 'star1', 'star2', 'star3', 'nearMiss', 'tap', 'tick', 'heartbeat', 'whoosh',
  'shield', 'streak', 'promote', 'trophy', 'gift',
] as const;

export type SoundName = (typeof SOUND_NAMES)[number];

/** The 6 tile-turn variants (a little higher or lower each). */
export const TURN_VARIANTS = 6;
/** Notes up the marimba scale: right0 (lowest) to right13. */
export const NOTE_COUNT = 14;
