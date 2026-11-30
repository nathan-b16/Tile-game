// GENERATED from src/leagueRules.ts by scripts/sync-shared.cjs. Don't edit here; edit src/leagueRules.ts.
// The weekly League rules shared by the app and the server (docs/league-backend-plan.md).
// Pure code, no React: scripts/sync-shared.cjs copies it to supabase/functions/_shared/ so the
// server builds exactly the same League boards as the app. Edit here, then `npm run sync-shared`.
import type { LevelDef } from './game.ts';
import { CLASSIC } from './palettes.ts';

const DAY = 24 * 60 * 60 * 1000;
/** Week 1 started Sunday 2026-01-04 00:00 UTC. Weeks run Sunday 00:00 → Saturday 23:59:59 UTC. */
export const LEAGUE_EPOCH = Date.UTC(2026, 0, 4);
/** A season is 4 weeks. */
export const SEASON_WEEKS = 4;

export const LEAGUE_RUNS_PER_DAY = 3;
export const DIVISION_SIZE = 30;
/** Crowns for 1st, 2nd and 3rd place in a division. */
export const PLACE_CROWNS = [15, 10, 5] as const;
/** In Gold, the top 4 of each division qualify for the Champions' Cup. */
export const CUP_QUALIFIERS = 4;

/** The week that contains `now`: number, id ("W48"), start and end (ms). */
export function weekInfo(now = Date.now()) {
  const n = Math.floor((now - LEAGUE_EPOCH) / (7 * DAY));
  const startsAt = LEAGUE_EPOCH + n * 7 * DAY;
  const endsAt = startsAt + 7 * DAY;
  return { number: n + 1, id: `W${n + 1}`, season: Math.ceil((n + 1) / SEASON_WEEKS), startsAt, endsAt };
}

/** UTC day key ("2026-12-01"), for the 3 League Runs a day. */
export const utcDay = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);

/**
 * How many move up and down in a division of `size` players. 30 players: 5 and 5. Smaller
 * divisions (early days) move fewer, about one in six, and at least one goes up.
 */
export function zoneSizes(size: number) {
  if (size <= 0) return { up: 0, down: 0 };
  return { up: Math.min(5, Math.max(1, Math.round(size / 6))), down: Math.min(5, Math.floor(size / 6)) };
}

/** More rounds first; same rounds → faster total time first. */
export const byScore = (a: { rounds: number; ms: number }, b: { rounds: number; ms: number }) => b.rounds - a.rounds || a.ms - b.ms;

/** Survival boards: the board grows and the look time shrinks as the rounds go on. */
const STAGES: [cols: number, rows: number, seconds: number][] = [
  [3, 3, 15], [3, 3, 12], [3, 3, 10],
  [4, 3, 15], [4, 3, 12],
  [4, 4, 18], [4, 4, 15], [4, 4, 12],
  [5, 4, 18], [5, 4, 15],
];

/** Round `round` (from 1) of a Survival or League Run. */
export function survivalStageDef(round: number, title = 'Survival'): LevelDef {
  const stage = STAGES[round - 1];
  const [cols, rows, seconds] = stage ?? [5, 5, Math.max(10, 20 - (round - STAGES.length - 1))];
  return {
    id: 0,
    title,
    shape: 'square',
    rows: Array(rows).fill(cols),
    palette: CLASSIC,
    seconds,
    reveal: 'all',
    pattern: 'random',
    hints: 0,
    parSeconds: 0,
  };
}

/** A League Run round: the same boards as Survival, no clues. */
export const leagueRoundDef = (round: number) => survivalStageDef(round, 'League Run');

/** "Ends in 2 days 5 hours" / "Ends in 3 hours 12 minutes". */
export function endsInText(endsAt: number, now = Date.now()) {
  const ms = Math.max(0, endsAt - now);
  const d = Math.floor(ms / DAY);
  const h = Math.floor((ms % DAY) / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
  if (d > 0) return `Ends in ${plural(d, 'day')} ${plural(h, 'hour')}`;
  if (h > 0) return `Ends in ${plural(h, 'hour')} ${plural(m, 'minute')}`;
  return `Ends in ${plural(m, 'minute')}`;
}
