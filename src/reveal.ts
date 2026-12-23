// Timing of the check reveal (the per-tile hop or shake after you tap Check) and the one sound Check
// plays. Pure functions with no app imports, so they're easy to test.
import { NOTE_COUNT, type SoundName } from './soundNames';

/** How long one tile's reveal animation takes (milliseconds). */
export const CHECK_MS = 420;
/** The wave starts a moment after Check is tapped. */
export const REVEAL_START_MS = 250;

/** Time between neighbouring tiles; the whole wave always stays near a second. */
export const revealStep = (count: number) => Math.min(90, 1100 / Math.max(1, count));

/** When the `order`-th tile (0, 1, 2 …) of `count` starts its reveal. */
export const revealDelay = (order: number, count: number) => REVEAL_START_MS + Math.round(order * revealStep(count));

/** When the last tile has finished (the confetti comes after it). */
export const revealEndMs = (count: number) => (count <= 0 ? 0 : revealDelay(count - 1, count) + CHECK_MS);

/**
 * The one sound Check plays, the moment you tap it (docs/sound-rework.md): the same simple note for
 * one, two or three stars, and a low one for no stars. Three stars add a cheer with the confetti.
 */
export const starSound = (stars: number): SoundName => (stars > 0 ? 'correct' : 'incorrect');

/**
 * Endless and League Runs: a cleared round's one note, a step higher each round (round 1: the
 * lowest), so the run climbs as you keep going. The top is reached at round 14 and stays there.
 */
export const runNote = (roundsCleared: number) => `right${Math.max(0, Math.min(NOTE_COUNT - 1, Math.floor(roundsCleared) - 1))}` as SoundName;
