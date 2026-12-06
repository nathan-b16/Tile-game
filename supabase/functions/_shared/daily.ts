// GENERATED from src/daily.ts by scripts/sync-shared.cjs. Don't edit here; edit src/daily.ts.
// Daily puzzle: one Classic board per UTC day, the same for everyone.
// Pure logic with no app imports, so the server (supabase/functions/_shared) uses the same file.
// Run `npm run sync-shared` after changing it. See docs/roadmap-features-and-engineering.md (A1).
import { hashString, type LevelDef } from './game.ts';
import { schemeForDay, SCHEMES, SCHEMES6 } from './palettes.ts';

/**
 * From this UTC day on, the Daily puzzle is a 2 by 2 or a 3 by 3 in a random color set (decided
 * 2026-12-06), both picked from the day, so everyone gets the same. Days before it keep the old
 * weekday boards: the server rebuilds a day's board to check answers, so a day must never change.
 */
export const SMALL_DAILY_FROM = '2026-12-08';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** The two boards of the small Daily: [side, seconds to look, seconds for three stars]. */
const SMALL: [size: 2 | 3, seconds: number, par: number][] = [
  [2, 8, 10],
  [3, 12, 25],
];

/**
 * Before SMALL_DAILY_FROM. Sunday = 0 … Saturday = 6. Classic boards only (decided 2026-11-29).
 * The size and time follow the weekday; the colors are the day's scheme from palettes.ts.
 */
const WEEK: { size: 3 | 4 | 5; seconds: number; name: string }[] = [
  { size: 3, seconds: 15, name: 'Sunday warm-up' },
  { size: 3, seconds: 12, name: 'Monday mix' },
  { size: 4, seconds: 20, name: 'Four by four Tuesday' },
  { size: 3, seconds: 10, name: 'Quick-look Wednesday' },
  { size: 4, seconds: 18, name: 'Thursday twist' },
  { size: 4, seconds: 15, name: 'Fast Friday' },
  { size: 5, seconds: 25, name: 'Weekend challenge' },
];

/** Streak reward: every 7 days of streak gives this many stars (decided 2026-11-29). */
export const STREAK_REWARD_STARS = 10;
export const STREAK_REWARD_EVERY = 7;

/** Today's UTC day as "2026-11-29" (the Daily puzzle changes at 00:00 UTC). */
export function utcDayString(now = Date.now()) {
  return new Date(now).toISOString().slice(0, 10);
}

/**
 * From this UTC day on, the Daily puzzle is Rings (being tried out, 2026-12-06). null = not yet:
 * only the preview in development builds plays it. Set a day at least one day ahead, then
 * redeploy the `daily` function (the server rebuilds each day's board, so a day must never change).
 */
export const RINGS_DAILY_FROM: string | null = null;

/** Rings: how many rings, and how many slices each (the day's four colors, each used twice). */
export const RINGS = 3;
export const RING_SLICES = 8;

/** The Rings puzzle for a day: three rings of eight slices in the day's color set. */
export function ringsDef(day: string): LevelDef & { dayName: string } {
  const scheme = SCHEMES[hashString(`daily-colors:${day}`) % SCHEMES.length];
  return {
    id: 200,
    title: 'Daily puzzle',
    tag: `Rings, ${scheme.name} colors`,
    dayName: DAY_NAMES[new Date(`${day}T00:00:00Z`).getUTCDay()],
    shape: 'ring',
    rows: Array(RINGS).fill(1),
    palette: Array.from({ length: RING_SLICES }, (_, k) => scheme.colors[k % scheme.colors.length]),
    seconds: 15,
    reveal: 'all',
    pattern: 'random',
    hints: 0,
    parSeconds: 30,
  };
}

/**
 * Octagons (being tried out, 2026-12-06): 2 by 2 octagons of eight slices (the day's four colors,
 * each twice) with one diamond of the four colors in the gap between them. Preview only for now.
 */
export function octagonsDef(day: string): LevelDef & { dayName: string } {
  const scheme = SCHEMES[hashString(`daily-colors:${day}`) % SCHEMES.length];
  return {
    id: 200,
    title: 'Daily puzzle',
    tag: `Octagons, ${scheme.name} colors`,
    dayName: DAY_NAMES[new Date(`${day}T00:00:00Z`).getUTCDay()],
    shape: 'oct',
    rows: [2, 2],
    palette: [...scheme.colors, ...scheme.colors],
    seconds: 15,
    reveal: 'all',
    pattern: 'random',
    hints: 0,
    parSeconds: 30,
  };
}

/**
 * Pentagons (being tried out, 2026-12-06): one pentagon in the middle and one on each of its five
 * sides, in five colors (the day's six-color set without its last color). Preview only for now.
 */
export function pentagonsDef(day: string): LevelDef & { dayName: string } {
  const scheme = SCHEMES6[hashString(`daily-colors:${day}`) % SCHEMES6.length];
  return {
    id: 200,
    title: 'Daily puzzle',
    tag: `Pentagons, ${scheme.name} colors`,
    dayName: DAY_NAMES[new Date(`${day}T00:00:00Z`).getUTCDay()],
    shape: 'pent',
    rows: [1, 5],
    palette: scheme.colors.slice(0, 5),
    seconds: 15,
    reveal: 'all',
    pattern: 'random',
    hints: 0,
    parSeconds: 30,
  };
}

/** The board for a day. id 200 keeps Daily scores apart from levels and Classic boards. */
export function dailyDef(day: string): LevelDef & { dayName: string } {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  if (RINGS_DAILY_FROM !== null && day >= RINGS_DAILY_FROM) return ringsDef(day);
  if (day >= SMALL_DAILY_FROM) {
    const [size, seconds, parSeconds] = SMALL[hashString(`daily-size:${day}`) % SMALL.length];
    const scheme = SCHEMES[hashString(`daily-colors:${day}`) % SCHEMES.length];
    return {
      id: 200,
      title: 'Daily puzzle',
      tag: `${size} by ${size}, ${scheme.name} colors`,
      dayName: DAY_NAMES[weekday],
      shape: 'square',
      rows: Array(size).fill(size),
      palette: scheme.colors,
      seconds,
      reveal: 'all',
      pattern: 'random',
      hints: 0, // no clues in the scored try
      parSeconds,
    };
  }
  const w = WEEK[weekday];
  const scheme = schemeForDay(day);
  return {
    id: 200,
    title: `Daily puzzle`,
    tag: `${w.size} by ${w.size}, ${scheme.name} colors`,
    dayName: w.name,
    shape: 'square',
    rows: Array(w.size).fill(w.size),
    palette: scheme.colors,
    seconds: w.seconds,
    reveal: 'all',
    pattern: 'random',
    hints: 0, // no clues in the scored try
    parSeconds: w.size === 3 ? 25 : w.size === 4 ? 45 : 70,
  };
}

/** Milliseconds until the next Daily puzzle (00:00 UTC). */
export function msUntilNextDaily(now = Date.now()) {
  const d = new Date(now);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1) - now;
}
