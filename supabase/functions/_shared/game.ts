// GENERATED from src/game.ts by scripts/sync-shared.cjs. Don't edit here; edit src/game.ts.
// Core game logic for Twirly Tiles — no UI here, so it can be reused/tested on its own.

export const COLORS = {
  red: '#E2402F',
  orange: '#FB8C00',
  yellow: '#F7BD22',
  green: '#3F9E46',
  blue: '#2361D3',
  purple: '#8E44AD',
  teal: '#00ACC1',
  pink: '#EC407A',
  // Colors for the extra four-color schemes (src/palettes.ts).
  navy: '#1F3A8A',
  sky: '#4FC3F7',
  mint: '#5CD6A9',
  cream: '#F4E6C3',
  lime: '#9BD13A',
  olive: '#7B8B2E',
  brown: '#8B5A3C',
  maroon: '#8E1B2D',
  mustard: '#D2A21E',
  coral: '#FF6F61',
  peach: '#FFB38A',
  lavender: '#B79CE0',
  magenta: '#D81B8C',
} as const;

export type ColorName = keyof typeof COLORS;
/**
 * 'tri' boards are pyramids: row r has 2r+1 triangles, alternating point-up / point-down.
 * 'ring' boards are one round dial: every "tile" is a whole ring (rows: one entry of 1 per ring,
 * innermost first), cut into palette.length slices, and a turn moves the ring by one slice.
 * 'quad' boards are Spinning quarters: every "tile" is a 2 by 2 block of square tiles (rows: blocks
 * per row) that spins as one piece, a quarter turn at a time. Its colors are its four squares' in
 * turn (top-left, top-right, bottom-right, bottom-left), four colors each, clockwise from the top.
 */
export type Shape = 'square' | 'hex' | 'tri' | 'ring' | 'quad';

export type LevelDef = {
  id: number;
  title: string;
  /** Short tag shown on the level card, e.g. "New colors". */
  tag?: string;
  /** Name of the color set this game uses ("Sunset"), when it was picked from a list. */
  scheme?: string;
  shape: Shape;
  /** Tiles per row. Hex rows are offset into a honeycomb. */
  rows: number[];
  /** Colors on every tile, each used once (so every rotation looks different). Length = sides. */
  palette: ColorName[];
  /** Memorize time. */
  seconds: number;
  /** 'all' = whole pattern visible; 'flash' = tiles light up one at a time. */
  reveal: 'all' | 'flash';
  /** 'random' = any rotation; 'matching' = touching edges share a color. */
  pattern: 'random' | 'matching';
  hints: number;
  /** Solve at least this fast, perfectly and without hints, for 3 stars. */
  parSeconds: number;
  /** Square grids only: rebuild the pattern flipped left↔right, or turned 90° clockwise. */
  transform?: 'mirror' | 'turn';
  /**
   * Special ways to play:
   * - 'echo': Simon style. Tiles flash one at a time in a growing sequence; rebuild only those.
   * - 'spot': the pattern comes back with 1-3 tiles turned; tap the ones that changed.
   */
  kind?: 'echo' | 'spot';
  /**
   * Square boards with a custom outline: one string per row, 'X' = tile, '.' = empty.
   * `rows` must then hold the tile count of each row (e.g. heart: [4, 5, 3, 1]).
   */
  mask?: string[];
};

export type Round = {
  def: LevelDef;
  /** What is shown while memorizing (same as the answer unless the level has a transform). */
  pattern: { tiles: ColorName[][]; turns: number[] };
  /** Colors per tile on the play board, unrotated, clockwise from the top. */
  tiles: ColorName[][];
  /** Turns (0..sides-1) per play tile that solve the board. */
  target: number[];
  /** Starting turns per tile on the board. */
  start: number[];
  /** Order tiles light up in for 'flash' reveal (and the Echo sequence). */
  flashOrder: number[];
  /** Spot the Change: the indexes of the tiles that were turned, and the turns shown on the board. */
  changed: number[];
  spotTurns: number[];
};

/**
 * Random numbers for building boards. Normally Math.random; while createRound runs with a seed
 * it's a seeded generator, so the same seed builds the same board on every device and on the
 * server (Daily puzzle, League).
 */
let rng: () => number = Math.random;

/** mulberry32: small, fast, good enough for shuffling tiles. */
export function seededRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A whole number from a string, e.g. a seed from "secret:2026-11-29". */
export function hashString(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export const randInt = (n: number) => Math.floor(rng() * n);

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const sidesOf = (def: LevelDef) => def.palette.length;
export const tileCount = (def: LevelDef) => def.rows.reduce((a, b) => a + b, 0);
export const norm = (turns: number, sides: number) => ((turns % sides) + sides) % sides;

// ---------- Matching-edge hexagons ----------
// Pointy-top hex wedges, clockwise: 0 upper-right, 1 right, 2 lower-right,
// 3 lower-left, 4 left, 5 upper-left. The wedge facing back is (dir + 3) % 6.

/** For each tile, its neighbours as [direction, tileIndex]. */
export function hexNeighbors(rows: number[]): [number, number][][] {
  const max = Math.max(...rows);
  const pos: { x: number; y: number }[] = [];
  rows.forEach((n, r) => {
    for (let c = 0; c < n; c++) pos.push({ x: (max - n) / 2 + c, y: r });
  });
  return pos.map((a) => {
    const out: [number, number][] = [];
    pos.forEach((b, j) => {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      if (dy === 0 && dx === 1) out.push([1, j]);
      if (dy === 0 && dx === -1) out.push([4, j]);
      if (dy === 1 && dx === 0.5) out.push([2, j]);
      if (dy === 1 && dx === -0.5) out.push([3, j]);
      if (dy === -1 && dx === 0.5) out.push([0, j]);
      if (dy === -1 && dx === -0.5) out.push([5, j]);
    });
    return out;
  });
}

/**
 * Colors as they should LOOK in the solved pattern, so that every pair of touching
 * wedges has the same color (they form diamonds). Random fill + restart on conflict.
 */
function matchingHexLook(rows: number[], palette: ColorName[]): ColorName[][] | null {
  const nb = hexNeighbors(rows);
  for (let attempt = 0; attempt < 5000; attempt++) {
    const look: ColorName[][] = [];
    let ok = true;
    for (let i = 0; i < nb.length && ok; i++) {
      const fixed: (ColorName | null)[] = Array(6).fill(null);
      for (const [dir, j] of nb[i]) if (j < i) fixed[dir] = look[j][(dir + 3) % 6];
      const used = fixed.filter((c): c is ColorName => c !== null);
      if (new Set(used).size !== used.length) {
        ok = false;
        break;
      }
      const rest = shuffle(palette.filter((c) => !used.includes(c)));
      look.push(fixed.map((c) => c ?? rest.pop()!));
    }
    if (ok) return look;
  }
  return null;
}

// ---------- Round creation ----------

/** Build a round. With a `seed`, the same def + seed always gives exactly the same round. */
export function createRound(def: LevelDef, seed?: number): Round {
  if (seed === undefined) return buildRound(def);
  const before = rng;
  rng = seededRng(seed);
  try {
    return buildRound(def);
  } finally {
    rng = before;
  }
}

function buildRound(def: LevelDef): Round {
  const count = tileCount(def);
  const sides = sidesOf(def);

  let tiles: ColorName[][];
  let target: number[];

  const look = def.pattern === 'matching' && def.shape === 'hex' ? matchingHexLook(def.rows, def.palette) : null;

  if (look) {
    // Pick a random target turn per tile, then un-rotate the solved look to get the tile's base colors.
    // A tile turned t times shows base[(k - t) mod n] at wedge k, so base[k] = look[(k + t) mod n].
    do {
      target = Array.from({ length: count }, () => randInt(sides));
    } while (new Set(target).size < 3);
    tiles = look.map((l, i) => l.map((_, k) => l[(k + target[i]) % sides]));
  } else if (def.shape === 'quad') {
    // Four squares per block. Turning a block can't look the same as before (checked anyway).
    tiles = Array.from({ length: count }, () => {
      let t: ColorName[];
      do t = [0, 1, 2, 3].flatMap(() => shuffle(def.palette));
      while ([1, 2, 3].some((k) => quadLook(t, k).join() === t.join()));
      return t;
    });
    do {
      target = Array.from({ length: count }, () => randInt(sides));
    } while (new Set(target).size < Math.min(3, count));
  } else if (def.shape === 'ring') {
    // A ring's palette repeats colors, so an order like red-blue-red-blue would look the same
    // after some turns and the answer wouldn't be the only one. Shuffle until it can't.
    tiles = Array.from({ length: count }, () => {
      let t: ColorName[];
      do t = shuffle(def.palette);
      while (hasTurnSymmetry(t));
      return t;
    });
    do {
      target = Array.from({ length: count }, () => randInt(sides));
    } while (new Set(target).size < Math.min(3, count));
  } else {
    tiles = Array.from({ length: count }, () => shuffle(def.palette));
    do {
      target = Array.from({ length: count }, () => randInt(sides));
    } while (new Set(target).size < Math.min(3, sides));
  }

  const pattern = { tiles, turns: target };
  if (def.transform && def.shape === 'square') {
    ({ tiles, target } = transformBoard(def, tiles, target, def.transform));
  }

  // Start: scrambled, with at most a quarter of the tiles already right.
  let start: number[];
  do {
    start = Array.from({ length: count }, () => randInt(sides));
  } while (start.filter((t, i) => t === target[i]).length > Math.floor(count / 4));

  // Spot the Change: turn 1-3 random tiles away from the pattern.
  const changed = def.kind === 'spot' ? shuffle([...Array(count).keys()]).slice(0, 1 + randInt(3)) : [];
  const spotTurns = target.map((t, i) => (changed.includes(i) ? (t + 1 + randInt(sides - 1)) % sides : t));

  return { def, pattern, tiles, target, start, flashOrder: shuffle([...Array(count).keys()]), changed, spotTurns };
}

/**
 * Spinning quarters: what a block's 16 colors look like after `t` quarter turns. The square in
 * spot k comes from spot k - t, and is itself turned t times.
 */
export function quadLook(colors: ColorName[], t: number): ColorName[] {
  return [0, 1, 2, 3].flatMap((k) => lookOf(colors.slice(norm(k - t, 4) * 4, norm(k - t, 4) * 4 + 4), t));
}

/** True when turning these colors by some part of a full turn shows exactly the same colors. */
export function hasTurnSymmetry(colors: ColorName[]) {
  const n = colors.length;
  for (let t = 1; t < n; t++) if (colors.every((c, k) => c === colors[(k + t) % n])) return true;
  return false;
}

/** What a tile looks like after `t` turns: wedge k shows base[(k - t) mod n]. */
export const lookOf = (base: ColorName[], t: number) => base.map((_, k) => base[norm(k - t, base.length)]);

/**
 * Builds the answer board for Mirror / Turned levels (square grids).
 * Mirror: positions flip left↔right and each tile becomes its own mirror image
 *   (left/right wedges swap) — so the play tiles are the mirrored versions.
 * Turn: the whole picture turns 90° clockwise: (r, c) → (c, R-1-r), each tile +1 turn.
 */
function transformBoard(def: LevelDef, tiles: ColorName[][], target: number[], kind: 'mirror' | 'turn') {
  const R = def.rows.length;
  const C = def.rows[0];
  const outTiles: ColorName[][] = Array(tiles.length);
  const outTarget: number[] = Array(tiles.length);
  for (let r = 0; r < R; r++) {
    for (let c = 0; c < C; c++) {
      const i = r * C + c;
      if (kind === 'mirror') {
        const j = r * C + (C - 1 - c);
        const look = lookOf(tiles[i], target[i]);
        const mirrored = look.map((_, k) => look[norm(-k, 4)]); // top/bottom stay, left↔right swap
        const t = randInt(4); // hide the answer: store the mirrored tile pre-rotated
        outTiles[j] = mirrored.map((_, k) => mirrored[(k + t) % 4]);
        outTarget[j] = t;
      } else {
        const j = c * R + (R - 1 - r); // new grid is R wide
        outTiles[j] = tiles[i];
        outTarget[j] = (target[i] + 1) % 4;
      }
    }
  }
  return { tiles: outTiles, target: outTarget };
}

export function checkBoard(round: Round, turns: number[]): boolean[] {
  const sides = sidesOf(round.def);
  return turns.map((t, i) => norm(t, sides) === round.target[i]);
}

/** 0 = failed (retry), 1 = ≥75% right, 2 = perfect, 3 = perfect + fast + no hints. */
export function scoreStars(def: LevelDef, correct: number, seconds: number, hintsUsed: number): number {
  const acc = correct / tileCount(def);
  if (acc < 0.75) return 0;
  if (acc < 1) return 1;
  if (hintsUsed === 0 && seconds <= def.parSeconds) return 3;
  return 2;
}

// ---------- Endless records ----------

/** An Endless result: rounds cleared, and the total rebuild time over those rounds. */
export type RunRecord = { rounds: number; ms: number };

/** More rounds wins; with the same rounds, the faster total time wins. */
export const betterRun = (a: RunRecord, b: RunRecord) =>
  a.rounds > b.rounds || (a.rounds === b.rounds && a.rounds > 0 && a.ms < b.ms);

/** 83456 ms -> "1:23.4" */
export function formatTime(ms: number) {
  const tenths = Math.floor(ms / 100);
  const m = Math.floor(tenths / 600);
  const sec = Math.floor((tenths % 600) / 10);
  return `${m}:${String(sec).padStart(2, '0')}.${tenths % 10}`;
}

// ---------- Spot the Change ----------

/**
 * Stars by mistakes (a missed change or a wrong mark each count as one):
 * none = 2 stars (3 if under par), exactly one with at least one change found = 1, else 0.
 */
export function spotStars(found: number, changes: number, wrongMarks: number, seconds: number, parSeconds: number) {
  const mistakes = changes - found + wrongMarks;
  if (mistakes === 0) return seconds <= parSeconds ? 3 : 2;
  if (mistakes === 1 && found > 0) return 1;
  return 0;
}

// ---------- Echo ----------

/** Milliseconds each tile stays lit in Echo. */
export const ECHO_MS = 900;

/** Echo stars from how many tiles of the sequence you repeated: all = 3, all but 1-2 = 2, half = 1. */
export function echoStars(cleared: number, total: number) {
  if (cleared >= total) return 3;
  if (cleared >= total - 2) return 2;
  if (cleared >= Math.ceil(total / 2)) return 1;
  return 0;
}
