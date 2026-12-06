import type { ColorName, LevelDef } from './game';
import { survivalStageDef } from './leagueRules';
import { CLASSIC, SCHEMES, SCHEMES3, SCHEMES6, schemesFor } from './palettes';

const RAINBOW: ColorName[] = SCHEMES6[0].colors;
const PRIMARY: ColorName[] = SCHEMES3[0].colors;

/** Stars to collect in each game (every Classic board, Shape and Twist). After that it's for fun. */
export const GAME_GOAL = 50;
/** Stars a round needs before the game moves on to new colors; below that you play the same colors again. */
export const NEXT_ROUND_STARS = 2;

/**
 * Shapes and Twists. Each is a collection of rounds: every round adds its stars, up to GAME_GOAL.
 * In order, each opens once the one before has at least one star.
 */
export const LEVELS: LevelDef[] = [
  {
    id: 8,
    title: 'Flower',
    tag: 'Seven hexagons, matching edges',
    shape: 'hex',
    rows: [2, 3, 2],
    palette: RAINBOW,
    seconds: 15,
    reveal: 'all',
    pattern: 'matching',
    hints: 2,
    parSeconds: 35,
  },
  {
    id: 14,
    title: 'Cubes',
    tag: 'Three faces, three turns',
    shape: 'hex', // a hexagon tile with 3 colors is drawn as a cube
    rows: [3, 4, 3],
    palette: PRIMARY,
    seconds: 15,
    reveal: 'all',
    pattern: 'random',
    hints: 2,
    parSeconds: 30,
  },
  {
    id: 10,
    title: 'Triangles',
    tag: 'Three colors, three turns',
    shape: 'tri',
    rows: [1, 3, 5],
    palette: PRIMARY,
    seconds: 15,
    reveal: 'all',
    pattern: 'random',
    hints: 2,
    parSeconds: 25,
  },
  {
    id: 4,
    title: 'Honeycomb',
    tag: 'Neighbors share edge colors',
    shape: 'hex',
    rows: [4, 5, 4],
    palette: RAINBOW,
    seconds: 20,
    reveal: 'all',
    pattern: 'matching',
    hints: 3,
    parSeconds: 60,
  },
  {
    id: 5,
    title: 'Flash',
    tag: 'Tiles show one at a time',
    shape: 'square',
    rows: [3, 3, 3],
    palette: CLASSIC,
    seconds: 15,
    reveal: 'flash',
    pattern: 'random',
    hints: 2,
    parSeconds: 30,
  },
  {
    id: 12,
    title: 'Echo',
    tag: 'Repeat a growing sequence',
    shape: 'square',
    rows: [3, 3, 3],
    palette: CLASSIC,
    seconds: 0, // Echo times itself: each tile of the step flashes for ECHO_MS
    reveal: 'all',
    pattern: 'random',
    hints: 0,
    parSeconds: 0,
    kind: 'echo',
  },
  {
    id: 6,
    title: 'Mirror',
    tag: 'Rebuild it flipped',
    shape: 'square',
    rows: [3, 3, 3],
    palette: CLASSIC,
    seconds: 15,
    reveal: 'all',
    pattern: 'random',
    hints: 2,
    parSeconds: 40,
    transform: 'mirror',
  },
  {
    id: 7,
    title: 'Turned',
    tag: 'Rebuild it turned a quarter',
    shape: 'square',
    rows: [3, 3, 3],
    palette: CLASSIC,
    seconds: 15,
    reveal: 'all',
    pattern: 'random',
    hints: 2,
    parSeconds: 40,
    transform: 'turn',
  },
  {
    id: 13,
    title: 'Spot the Change',
    tag: 'Find the tiles that turned',
    shape: 'square',
    rows: [3, 3, 3],
    palette: CLASSIC,
    seconds: 8,
    reveal: 'all',
    pattern: 'random',
    hints: 0,
    parSeconds: 12,
    kind: 'spot',
  },
];

/** How levels are grouped in the New Game sheet. */
export const GROUPS: { title: string; ids: number[] }[] = [
  { title: 'Shapes', ids: [8, 14, 10, 4] },
  { title: 'Twists', ids: [5, 12, 6, 7, 13] },
];

/**
 * Games held back for now (closed test, decided 2026-12-02): Cubes, Triangles, Honeycomb, Mirror,
 * Turned, Spot the Change. They show as a plain "Coming soon" row, with no name or picture, and
 * can't be played. Remove an id here to bring that game back.
 */
export const COMING_SOON = new Set<number>([14, 10, 4, 6, 7, 13]);

/**
 * Premium games opened to everyone during the closed test, one update at a time (decided
 * 2026-12-02). Add an id to open it: 8 Flower · 5 Flash · 12 Echo. A game in this set is open
 * at once, without the unlock chain (decided 2026-12-06: 4 by 4 is Coming soon, so the chain's
 * first step can't be reached). docs/launch-day-preparation.md has the plan.
 */
export const FREE_FOR_TEST = new Set<number>([12]);

/**
 * Survival and Classic Survival locked for the closed test (decided 2026-12-06): they show in All
 * games with a lock and "Coming soon", and can't be played. Records already set are kept. League
 * Runs are separate and stay open. Set to false to open them again (docs/launch-day-preparation.md).
 */
export const ENDLESS_LOCKED = true;

/** Endless without the 3-runs-a-day limit for everyone during the test (Premium always has it). */
export const ENDLESS_UNLIMITED = false;

/** The playable level before / after `idx` in LEVELS order, skipping Coming soon ones (-1: none). */
export function prevOpenLevel(idx: number) {
  for (let i = idx - 1; i >= 0; i--) if (!COMING_SOON.has(LEVELS[i].id)) return i;
  return -1;
}
export function nextOpenLevel(idx: number) {
  for (let i = idx + 1; i < LEVELS.length; i++) if (!COMING_SOON.has(LEVELS[i].id)) return i;
  return -1;
}

/**
 * Whether League Runs need Premium. Off for the closed test: everyone signed in can play.
 * At launch set this to true AND run `update public.app_settings set league_needs_premium = true;`
 * on the server (supabase/migrations/20261202000000_league_open.sql).
 */
export const LEAGUE_NEEDS_PREMIUM = false;

// ---------- Classic boards: collect stars to open the next size ----------

/**
 * The four-color schemes (src/palettes.ts). A Classic board moves to the next one each time you pass.
 * Endless and the League always use Classic.
 */
export const PALETTES = SCHEMES;

/**
 * A Shapes/Twists level in one of the color sets for its number of colors: four-color levels use
 * SCHEMES, Cubes and Triangles SCHEMES3, Flower and Honeycomb SCHEMES6 (src/palettes.ts).
 */
export function levelDef(level: LevelDef, schemeIdx: number): LevelDef {
  const sets = schemesFor(level.palette.length);
  const s = sets[schemeIdx % sets.length];
  return { ...level, palette: s.colors, tag: level.tag, scheme: s.name };
}

/**
 * Which Classic board: its key in the save (tierStars, tierPalette). Square boards use their side
 * (2, 3, 4, 5); 23 is the 2 by 3. Keys are kept forever, since saves store progress under them.
 */
export type TierKey = 2 | 23 | 3 | 4 | 5;

export type Tier = {
  key: TierKey;
  /** Tiles across and down. */
  cols: number;
  rows: number;
  title: string;
  /** Stars to collect on this board. Reaching it opens the next board. */
  goal: number;
  seconds: number;
  hints: number;
  parSeconds: number;
};

/** In order: collecting a board's stars opens the next one. */
export const TIERS: Tier[] = [
  { key: 2, cols: 2, rows: 2, title: '2 by 2', goal: GAME_GOAL, seconds: 8, hints: 1, parSeconds: 10 },
  // 2 rows of 3 tiles (named rows by columns, as decided 2026-12-06).
  { key: 23, cols: 3, rows: 2, title: '2 by 3', goal: GAME_GOAL, seconds: 10, hints: 1, parSeconds: 16 },
  { key: 3, cols: 3, rows: 3, title: '3 by 3', goal: GAME_GOAL, seconds: 15, hints: 2, parSeconds: 25 },
  { key: 4, cols: 4, rows: 4, title: '4 by 4', goal: GAME_GOAL, seconds: 20, hints: 3, parSeconds: 45 },
];

/**
 * Classic boards held back for the closed test (decided 2026-12-06): hidden (All games shows a
 * plain "Coming soon" row instead) and can't be played; their saved stars are kept. Remove a key
 * here to bring that board back (docs/launch-day-preparation.md).
 */
export const CLASSIC_HIDDEN = new Set<TierKey>([4]);

/** The Classic boards players can see, in order. */
export const SHOWN_TIERS = TIERS.filter((t) => !CLASSIC_HIDDEN.has(t.key));

export const tierOf = (key: TierKey) => TIERS.find((t) => t.key === key)!;

/**
 * A Classic board opens once the board before it has all its stars. A player with stars on this
 * board or a later one keeps it open, so saves from before 2 by 2 and 2 by 3 don't lose 3 by 3.
 * Hidden boards never open.
 */
export function tierOpen(key: TierKey, stars: Partial<Record<TierKey, number>>) {
  if (CLASSIC_HIDDEN.has(key)) return false;
  const i = TIERS.findIndex((t) => t.key === key);
  if (i <= 0) return true;
  const prev = TIERS[i - 1];
  return (stars[prev.key] ?? 0) >= prev.goal || TIERS.slice(i).some((t) => (stars[t.key] ?? 0) > 0);
}

/** A game on a classic board, in one of the color sets. Ids 100 + key keep them apart from levels. */
export function tierDef(t: Tier, paletteIdx: number): LevelDef {
  const p = PALETTES[paletteIdx % PALETTES.length];
  return {
    id: 100 + t.key,
    title: t.title,
    tag: `${p.name} colors`,
    shape: 'square',
    rows: Array(t.rows).fill(t.cols),
    palette: p.colors,
    seconds: t.seconds,
    reveal: 'all',
    pattern: 'random',
    hints: t.hints,
    parSeconds: t.parSeconds,
  };
}

/** The two Endless games: Survival grows each round; Classic Survival stays 3 by 3, 10 seconds. */
/** 'league' is a League Run: same rules as Survival, scored for the weekly League. */
/** 'cup' / 'cupFinal' are Champions' Cup deathmatch runs (docs/tournament-plan.md). */
export type EndlessMode = 'grow' | 'classic' | 'league' | 'cup' | 'cupFinal';

/**
 * Champions' Cup deathmatch boards (decided 2026-11-29): every 5 boards cleared, the board grows
 * one step. Each new square size (4×4, 5×5) adds 5 seconds to look. From 5×5 on it stays 5×5.
 * [columns, rows, seconds]
 */
export const CUP_STEPS: [cols: number, rows: number, seconds: number][] = [
  [3, 3, 10],
  [3, 4, 10],
  [4, 4, 15],
  [4, 5, 15],
  [5, 5, 20],
];
export const CUP_BOARDS_PER_STEP = 5;

/** Board `n` (1, 2, 3 …) of a Cup run: growing size, and a different color scheme every board. */
export function cupBoardDef(n: number): LevelDef {
  const [cols, rows, seconds] = CUP_STEPS[Math.min(CUP_STEPS.length - 1, Math.floor((n - 1) / CUP_BOARDS_PER_STEP))];
  const scheme = SCHEMES[(n - 1) % SCHEMES.length];
  return {
    id: 0,
    title: "Champions' Cup",
    tag: `${scheme.name} colors`,
    shape: 'square',
    rows: Array(rows).fill(cols),
    palette: scheme.colors,
    seconds,
    reveal: 'all',
    pattern: 'random',
    hints: 0,
    parSeconds: 0,
  };
}

/** The Cup Final: a 16-hexagon Honeycomb (rows of 5, 6, 5), matching edges, 15 seconds to look, every board. */
export function cupFinalDef(): LevelDef {
  return {
    id: 0,
    title: "Champions' Cup Final",
    tag: 'Honeycomb, 16 hexagons',
    shape: 'hex',
    rows: [5, 6, 5],
    palette: RAINBOW,
    seconds: 15,
    reveal: 'all',
    pattern: 'matching',
    hints: 0,
    parSeconds: 0,
  };
}

export const ENDLESS: { mode: EndlessMode; title: string; line: string }[] = [
  { mode: 'grow', title: 'Survival', line: 'The board grows each round. One wrong tile ends the run.' },
  { mode: 'classic', title: 'Classic Survival', line: '3 by 3, Classic colors, 10 seconds every round.' },
];

export function survivalDef(round: number, mode: EndlessMode = 'grow'): LevelDef {
  if (mode === 'cup') return cupBoardDef(round);
  if (mode === 'cupFinal') return cupFinalDef();
  if (mode === 'classic') {
    return {
      id: 0,
      title: 'Classic Survival',
      shape: 'square',
      rows: [3, 3, 3],
      palette: CLASSIC,
      seconds: 10,
      reveal: 'all',
      pattern: 'random',
      hints: 0,
      parSeconds: 0,
    };
  }
  // Survival and League Runs: the board grows and the look time shrinks (src/leagueRules.ts).
  return survivalStageDef(round, mode === 'league' ? 'League Run' : 'Survival');
}
