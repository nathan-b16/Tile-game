// GENERATED from src/palettes.ts by scripts/sync-shared.cjs. Don't edit here; edit src/palettes.ts.
// Four-color schemes for boards with square tiles (Classic boards, the Daily puzzle, and the
// four-color Shapes and Twists). Endless always uses Classic. Pure data with no app imports, so the
// server uses the same file (npm run sync-shared copies it to supabase/functions/_shared).
//
// ORDER MATTERS: saved games remember which scheme comes next by its position in this list,
// so new schemes are only ever added at the END, and Classic and Sunset stay first.
import type { ColorName } from './game.ts';

export type Scheme = { id: string; name: string; colors: ColorName[] };

export const SCHEMES: Scheme[] = [
  { id: 'classic', name: 'Classic', colors: ['red', 'blue', 'yellow', 'green'] },
  { id: 'sunset', name: 'Sunset', colors: ['orange', 'purple', 'teal', 'pink'] },
  { id: 'ocean', name: 'Ocean', colors: ['blue', 'teal', 'mint', 'cream'] },
  { id: 'candy', name: 'Candy', colors: ['pink', 'mint', 'lavender', 'yellow'] },
  { id: 'autumn', name: 'Autumn', colors: ['maroon', 'orange', 'cream', 'olive'] },
  { id: 'berry', name: 'Berry', colors: ['magenta', 'purple', 'lime', 'cream'] },
  { id: 'forest', name: 'Forest', colors: ['green', 'brown', 'cream', 'orange'] },
  { id: 'neon', name: 'Neon', colors: ['magenta', 'lime', 'sky', 'orange'] },
  { id: 'pastel', name: 'Pastel', colors: ['peach', 'mint', 'sky', 'pink'] },
  { id: 'fire', name: 'Fire', colors: ['maroon', 'red', 'yellow', 'cream'] },
  { id: 'winter', name: 'Winter', colors: ['navy', 'sky', 'cream', 'coral'] },
  { id: 'jewel', name: 'Jewel', colors: ['purple', 'teal', 'mustard', 'coral'] },
];

export const CLASSIC = SCHEMES[0].colors;
export const SUNSET = SCHEMES[1].colors;

/** The scheme for a UTC day ("2026-11-29"): every day of the year uses the next one, so everyone gets the same. */
export function schemeForDay(day: string): Scheme {
  const dayNumber = Math.floor(Date.parse(`${day}T00:00:00Z`) / 86400000);
  return SCHEMES[((dayNumber % SCHEMES.length) + SCHEMES.length) % SCHEMES.length];
}

/** A random scheme index different from `except` (so two games in a row don't look the same). */
export function randomSchemeIndex(except?: number, random: () => number = Math.random) {
  let i = Math.floor(random() * SCHEMES.length);
  if (i === except) i = (i + 1 + Math.floor(random() * (SCHEMES.length - 1))) % SCHEMES.length;
  return i;
}
