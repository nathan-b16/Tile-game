// GENERATED from src/daily.ts by scripts/sync-shared.cjs. Don't edit here; edit src/daily.ts.
// Daily puzzle: one Classic board per UTC day, the same for everyone.
// Pure logic with no app imports, so the server (supabase/functions/_shared) uses the same file.
// Run `npm run sync-shared` after changing it. See docs/roadmap-features-and-engineering.md (A1).
import type { LevelDef } from './game.ts';
import { schemeForDay } from './palettes.ts';

/**
 * Sunday = 0 … Saturday = 6. Classic boards only (decided 2026-11-29). The size and time follow
 * the weekday; the colors are the day's scheme from palettes.ts, a different one every day.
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

/** The board for a day. id 200 keeps Daily scores apart from levels and Classic boards. */
export function dailyDef(day: string): LevelDef & { dayName: string } {
  const w = WEEK[new Date(`${day}T00:00:00Z`).getUTCDay()];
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
