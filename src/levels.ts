import type { ColorName, LevelDef } from './game';
import { CLASSIC, SCHEMES } from './palettes';

const RAINBOW: ColorName[] = ['red', 'orange', 'yellow', 'green', 'blue', 'purple'];
const PRIMARY: ColorName[] = ['red', 'yellow', 'blue'];

/** Shapes and Twists, played in order; each unlocks after the previous is passed (1+ star). */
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
    id: 11,
    title: 'Heart',
    tag: 'Thirteen tiles in a heart',
    shape: 'square',
    rows: [4, 5, 3, 1],
    mask: ['XX.XX', 'XXXXX', '.XXX.', '..X..'],
    palette: CLASSIC,
    seconds: 20,
    reveal: 'all',
    pattern: 'random',
    hints: 3,
    parSeconds: 45,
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
  { title: 'Shapes', ids: [8, 14, 10, 11, 4] },
  { title: 'Twists', ids: [5, 12, 6, 7, 13] },
];

// ---------- Classic boards: collect stars to open the next size ----------

/**
 * The four-color schemes (src/palettes.ts). A Classic board moves to the next one each time you pass.
 * Endless and the League always use Classic.
 */
export const PALETTES = SCHEMES;

/**
 * A Shapes/Twists level in one of the four-color schemes. Levels that aren't four colors
 * (Flower, Cubes, Triangles, Honeycomb) keep their own colors.
 */
export function levelDef(level: LevelDef, schemeIdx: number): LevelDef {
  if (level.palette.length !== 4) return level;
  return { ...level, palette: SCHEMES[schemeIdx % SCHEMES.length].colors };
}

export type Tier = {
  size: 3 | 4 | 5;
  title: string;
  /** Stars to collect on this board. Reaching it opens the next size. */
  goal: number;
  seconds: number;
  hints: number;
  parSeconds: number;
};

export const TIERS: Tier[] = [
  { size: 3, title: '3 by 3', goal: 50, seconds: 15, hints: 2, parSeconds: 25 },
  { size: 4, title: '4 by 4', goal: 60, seconds: 20, hints: 3, parSeconds: 45 },
  { size: 5, title: '5 by 5', goal: 70, seconds: 25, hints: 4, parSeconds: 70 },
];

/** A game on a classic board, in one of the color sets. Ids 103/104/105 keep them apart from levels. */
export function tierDef(t: Tier, paletteIdx: number): LevelDef {
  const p = PALETTES[paletteIdx % PALETTES.length];
  return {
    id: 100 + t.size,
    title: t.title,
    tag: `${p.name} colors`,
    shape: 'square',
    rows: Array(t.size).fill(t.size),
    palette: p.colors,
    seconds: t.seconds,
    reveal: 'all',
    pattern: 'random',
    hints: t.hints,
    parSeconds: t.parSeconds,
  };
}

/**
 * Survival: endless rounds, one mistake ends the run. Each cleared round either
 * shortens the memorize time or grows the board.
 */
const SURVIVAL_STAGES: [cols: number, rows: number, seconds: number][] = [
  [3, 3, 15], [3, 3, 12], [3, 3, 10],
  [4, 3, 15], [4, 3, 12],
  [4, 4, 18], [4, 4, 15], [4, 4, 12],
  [5, 4, 18], [5, 4, 15],
];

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
  const stage = SURVIVAL_STAGES[round - 1];
  const [cols, rows, seconds] = stage ?? [5, 5, Math.max(10, 20 - (round - SURVIVAL_STAGES.length - 1))];
  return {
    id: 0,
    title: 'Survival',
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
