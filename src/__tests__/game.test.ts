import { describe, expect, test } from '@jest/globals';
import {
  betterRun,
  checkBoard,
  createRound,
  echoStars,
  formatTime,
  hashString,
  LevelDef,
  lookOf,
  norm,
  scoreStars,
  seededRng,
  sidesOf,
  spotStars,
  tileCount,
} from '../game';
import { ringsDef } from '../daily';
import { CLASSIC_HIDDEN, LEVELS, SHOWN_TIERS, survivalDef, tierDef, tierOf, tierOpen, TIERS } from '../levels';

const byId = (id: number) => LEVELS.find((l) => l.id === id)!;
const ALL_DEFS: LevelDef[] = [...LEVELS, ...TIERS.map((t) => tierDef(t, 0)), ...TIERS.map((t) => tierDef(t, 1)), survivalDef(1), survivalDef(12), survivalDef(1, 'classic'), ringsDef('2026-12-10')];

describe('createRound', () => {
  test.each(ALL_DEFS.map((d) => [d.title, d] as const))('%s: the target solves the board', (_name, def) => {
    for (let k = 0; k < 20; k++) {
      const round = createRound(def);
      const count = tileCount(def);
      expect(round.tiles).toHaveLength(count);
      expect(round.target).toHaveLength(count);
      expect(round.start).toHaveLength(count);
      expect(checkBoard(round, round.target).every(Boolean)).toBe(true);
      // Each tile uses every palette color exactly once.
      for (const t of round.tiles) expect([...t].sort()).toEqual([...def.palette].sort());
    }
  });

  test('the start is scrambled: at most a quarter of the tiles already right', () => {
    const def = tierDef(tierOf(4), 0);
    for (let k = 0; k < 50; k++) {
      const r = createRound(def);
      const right = r.start.filter((t, i) => t === r.target[i]).length;
      expect(right).toBeLessThanOrEqual(Math.floor(tileCount(def) / 4));
    }
  });

  test('flash order visits every tile once', () => {
    const r = createRound(byId(5));
    expect([...r.flashOrder].sort((a, b) => a - b)).toEqual([...Array(9).keys()]);
  });

  test('Spot the Change turns 1 to 3 tiles, and only those differ', () => {
    for (let k = 0; k < 30; k++) {
      const r = createRound(byId(13));
      expect(r.changed.length).toBeGreaterThanOrEqual(1);
      expect(r.changed.length).toBeLessThanOrEqual(3);
      r.spotTurns.forEach((t, i) => expect(t !== r.target[i]).toBe(r.changed.includes(i)));
    }
  });

  test('matching hexagons: touching edges share a color in the solved look', () => {
    const def = byId(4); // Honeycomb
    const r = createRound(def);
    const look = r.tiles.map((t, i) => lookOf(t, r.target[i]));
    // Same row neighbours: right wedge (1) of a tile meets the left wedge (4) of the next.
    let i = 0;
    for (const n of def.rows) {
      for (let c = 0; c < n - 1; c++) expect(look[i + c][1]).toBe(look[i + c + 1][4]);
      i += n;
    }
  });

  test('Mirror and Turned: the answer board is solvable', () => {
    for (const id of [6, 7]) {
      const r = createRound(byId(id));
      expect(checkBoard(r, r.target).every(Boolean)).toBe(true);
    }
  });
});

describe('seeded rounds', () => {
  test('the same seed builds exactly the same round', () => {
    const def = tierDef(tierOf(4), 1);
    expect(createRound(def, 12345)).toEqual(createRound(def, 12345));
  });

  test('different seeds build different rounds', () => {
    const def = tierDef(tierOf(4), 0);
    expect(createRound(def, 1).start).not.toEqual(createRound(def, 2).start);
  });

  test('a seeded round leaves normal randomness alone afterwards', () => {
    createRound(tierDef(tierOf(3), 0), 7);
    const a = createRound(tierDef(tierOf(3), 0));
    const b = createRound(tierDef(tierOf(3), 0));
    expect(a.start).not.toEqual(b.start);
  });

  test('seededRng and hashString are stable', () => {
    const r = seededRng(42);
    expect([r(), r(), r()]).toEqual([0.6011037519201636, 0.44829055899754167, 0.8524657934904099]);
    expect(hashString('twirly:2026-11-29')).toBe(hashString('twirly:2026-11-29'));
    expect(hashString('a')).not.toBe(hashString('b'));
  });
});

describe('checkBoard', () => {
  test('extra full turns still count as right', () => {
    const def = tierDef(tierOf(3), 0);
    const r = createRound(def, 3);
    const turned = r.target.map((t) => t + 4 * 3);
    expect(checkBoard(r, turned).every(Boolean)).toBe(true);
  });

  test('marks exactly the wrong tiles', () => {
    const r = createRound(tierDef(tierOf(3), 0), 9);
    const turns = [...r.target];
    turns[2] += 1;
    turns[5] += 2;
    const res = checkBoard(r, turns);
    expect(res.map((ok, i) => (ok ? -1 : i)).filter((i) => i >= 0)).toEqual([2, 5]);
  });
});

describe('scoring', () => {
  const def = tierDef(tierOf(3), 0); // 9 tiles, par 25 s
  test('scoreStars', () => {
    expect(scoreStars(def, 6, 10, 0)).toBe(0); // under 75%
    expect(scoreStars(def, 7, 10, 0)).toBe(1); // 78%
    expect(scoreStars(def, 9, 40, 0)).toBe(2); // perfect but slow
    expect(scoreStars(def, 9, 20, 1)).toBe(2); // perfect but used a clue
    expect(scoreStars(def, 9, 25, 0)).toBe(3); // perfect, fast, no clues
  });
  test('spotStars', () => {
    expect(spotStars(2, 2, 0, 5, 12)).toBe(3);
    expect(spotStars(2, 2, 0, 20, 12)).toBe(2);
    expect(spotStars(1, 2, 0, 5, 12)).toBe(1);
    expect(spotStars(0, 1, 0, 5, 12)).toBe(0);
    expect(spotStars(1, 1, 2, 5, 12)).toBe(0);
  });
  test('echoStars', () => {
    expect(echoStars(9, 9)).toBe(3);
    expect(echoStars(7, 9)).toBe(2);
    expect(echoStars(5, 9)).toBe(1);
    expect(echoStars(4, 9)).toBe(0);
  });
  test('betterRun: more rounds wins, then the faster time', () => {
    expect(betterRun({ rounds: 5, ms: 9000 }, { rounds: 4, ms: 1000 })).toBe(true);
    expect(betterRun({ rounds: 5, ms: 1000 }, { rounds: 5, ms: 2000 })).toBe(true);
    expect(betterRun({ rounds: 5, ms: 3000 }, { rounds: 5, ms: 2000 })).toBe(false);
    expect(betterRun({ rounds: 0, ms: 0 }, { rounds: 0, ms: 100 })).toBe(false);
  });
});

describe('Classic boards', () => {
  test('2 by 2, then 2 by 3, then 3 by 3 and 4 by 4', () => {
    expect(TIERS.map((t) => t.title)).toEqual(['2 by 2', '2 by 3', '3 by 3', '4 by 4']);
    expect(tierDef(tierOf(2), 0).rows).toEqual([2, 2]);
    expect(tierDef(tierOf(2), 0).id).toBe(102);
    // 2 by 3: two rows of three tiles.
    expect(tierDef(tierOf(23), 0).rows).toEqual([3, 3]);
    expect(tierDef(tierOf(23), 0).id).toBe(123);
    expect(tierDef(tierOf(4), 0).rows).toEqual([4, 4, 4, 4]);
  });

  test('2 by 2 scoring: one wrong tile of four is still a star', () => {
    const def = tierDef(tierOf(2), 0); // par 10 s
    expect(scoreStars(def, 2, 5, 0)).toBe(0);
    expect(scoreStars(def, 3, 5, 0)).toBe(1);
    expect(scoreStars(def, 4, 10, 0)).toBe(3);
    expect(scoreStars(def, 4, 11, 0)).toBe(2);
  });

  test('a new player starts on 2 by 2; 50 stars open 2 by 3, then 50 there open 3 by 3', () => {
    const none = { 2: 0, 23: 0, 3: 0, 4: 0, 5: 0 };
    expect(TIERS.every((t) => t.goal === 50)).toBe(true);
    expect(tierOpen(2, none)).toBe(true);
    expect(tierOpen(23, none)).toBe(false);
    expect(tierOpen(23, { ...none, 2: 49 })).toBe(false);
    expect(tierOpen(23, { ...none, 2: 50 })).toBe(true);
    expect(tierOpen(3, { ...none, 2: 50, 23: 49 })).toBe(false);
    expect(tierOpen(3, { ...none, 2: 50, 23: 50 })).toBe(true);
  });

  test('4 by 4 is hidden for the closed test: never open, not shown', () => {
    expect(CLASSIC_HIDDEN.has(4)).toBe(true);
    expect(tierOpen(4, { 2: 50, 23: 50, 3: 50, 4: 0, 5: 0 })).toBe(false);
    expect(tierOpen(4, { 3: 50, 4: 30, 5: 0 })).toBe(false);
    expect(SHOWN_TIERS.map((t) => t.title)).toEqual(['2 by 2', '2 by 3', '3 by 3']);
  });

  test('saves from before 2 by 2 and 2 by 3 keep 3 by 3 open, and get 2 by 3 too', () => {
    // An older save has no 2 or 23 entry at all.
    expect(tierOpen(3, { 3: 12, 4: 0, 5: 0 })).toBe(true);
    expect(tierOpen(23, { 3: 12, 4: 0, 5: 0 })).toBe(true);
    expect(tierOpen(3, { 3: 50, 4: 7, 5: 0 })).toBe(true);
  });
});

describe('small helpers', () => {
  test('formatTime', () => {
    expect(formatTime(0)).toBe('0:00.0');
    expect(formatTime(83456)).toBe('1:23.4');
    expect(formatTime(600000)).toBe('10:00.0');
  });
  test('norm wraps negatives', () => {
    expect(norm(-1, 4)).toBe(3);
    expect(norm(9, 4)).toBe(1);
  });
  test('sides and tile counts', () => {
    expect(sidesOf(byId(8))).toBe(6);
    expect(tileCount(byId(4))).toBe(13); // Honeycomb: 4 + 5 + 4
  });
});
