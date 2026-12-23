// Timing of the check reveal (the per-tile hop or shake after you tap Check) and which sounds go
// with it. Pure functions with no app imports, so they're easy to test.
import type { SoundName } from './soundNames';

/** How long one tile's reveal animation takes (milliseconds). */
export const CHECK_MS = 420;
/** The wave starts a moment after Check is tapped. */
export const REVEAL_START_MS = 250;

/** Time between neighbouring tiles; the whole wave always stays near a second. */
export const revealStep = (count: number) => Math.min(90, 1100 / Math.max(1, count));

/** When the `order`-th tile (0, 1, 2 …) of `count` starts its reveal. */
export const revealDelay = (order: number, count: number) => REVEAL_START_MS + Math.round(order * revealStep(count));

/** When the last tile has finished, so the result sounds can come after the wave. */
export const revealEndMs = (count: number) => (count <= 0 ? 0 : revealDelay(count - 1, count) + CHECK_MS);

/**
 * Which of the 10 marimba notes (0 = lowest) the `order`-th right tile plays, out of `rights` right
 * tiles. The notes always climb across the whole scale, so a perfect board is one rising run
 * whether it has 9 tiles or 25.
 */
export const rightNote = (order: number, rights: number) => (rights <= 1 ? 4 : Math.round((order * 9) / (rights - 1)));

/** How many notes the wave can start higher (the scale has 14 notes; a wave uses 10). */
export const MAX_LIFT = 4;

/**
 * How many notes higher the wave starts after `goodInARow` good rounds in a row of the same game:
 * one note per good round, up to MAX_LIFT. A weaker round starts it at the bottom again.
 */
export const waveLift = (goodInARow: number) => Math.max(0, Math.min(MAX_LIFT, Math.floor(goodInARow)));

/**
 * The sound for each right tile of the wave, in order, climbing the scale. Wrong tiles are silent
 * (they only shake): the tiles are so close together that a second sound would play over the notes.
 * `lift` (from waveLift) starts the climb that many notes higher.
 */
export function waveSounds(results: boolean[], inPlay: number[], lift = 0): { tile: number; name: SoundName; at: number }[] {
  const rights = inPlay.filter((i) => results[i]).length;
  const up = waveLift(lift);
  let r = 0;
  return inPlay
    .map((tile, order) => ({ tile, at: revealDelay(order, inPlay.length) }))
    .filter(({ tile }) => results[tile])
    .map(({ tile, at }) => ({ tile, name: `right${rightNote(r++, rights) + up}` as SoundName, at }));
}

/**
 * What plays after the wave: a perfect board gets the flourish, one tile away gets a soft sigh,
 * otherwise one note per star earned (none for no stars).
 */
export function resultSounds(correct: number, total: number, stars: number): { name: SoundName; after: number }[] {
  if (total > 0 && correct === total) return [{ name: 'perfect', after: 0 }];
  if (total - correct === 1) return [{ name: 'nearMiss', after: 0 }];
  return ([ 'star1', 'star2', 'star3' ] as const).slice(0, Math.max(0, Math.min(3, stars))).map((name, i) => ({ name, after: i * 220 }));
}

/**
 * Endless and League Runs have no wave: a cleared round plays two notes instead, a step higher
 * each round (round 1: the lowest), so the run climbs as you keep going. The top is reached at
 * round 12 and stays there.
 */
export function climbNotes(roundsCleared: number): { name: SoundName; after: number }[] {
  const k = Math.max(0, Math.min(11, Math.floor(roundsCleared) - 1));
  return [
    { name: `right${k}` as SoundName, after: 0 },
    { name: `right${k + 2}` as SoundName, after: 110 },
  ];
}
