import { describe, expect, test } from '@jest/globals';
import { checkBoard, createRound, hasTurnSymmetry, lookOf, quadLook, tileCount } from '../game';
import { dailyDef, msUntilNextDaily, quartersDef, RING_SLICES, RINGS, RINGS_DAILY_FROM, ringsDef, SMALL_DAILY_FROM, utcDayString } from '../daily';
import { SCHEMES } from '../palettes';

describe('Daily puzzle', () => {
  test('changes at 00:00 UTC', () => {
    expect(utcDayString(Date.UTC(2026, 10, 29, 23, 59, 59))).toBe('2026-11-29');
    expect(utcDayString(Date.UTC(2026, 10, 30, 0, 0, 0))).toBe('2026-11-30');
  });

  test('from SMALL_DAILY_FROM: a 2 by 2 or 3 by 3 in a random color set, the same for everyone', () => {
    const start = Date.parse(`${SMALL_DAILY_FROM}T00:00:00Z`);
    const days = Array.from({ length: 60 }, (_, i) => utcDayString(start + i * 86400000));
    const defs = days.map(dailyDef);
    for (const d of defs) {
      expect([2, 3]).toContain(d.rows.length);
      expect(d.rows.every((n) => n === d.rows.length)).toBe(true);
      expect(d.hints).toBe(0);
      expect(d.seconds).toBe(d.rows.length === 2 ? 8 : 12);
    }
    // Both sizes come up, colors aren't in a fixed order, and a day never changes.
    expect(new Set(defs.map((d) => d.rows.length)).size).toBe(2);
    expect(new Set(defs.map((d) => d.palette.join())).size).toBeGreaterThan(6);
    const inOrder = defs.slice(1).every((d, i) => SCHEMES.findIndex((s) => s.colors === d.palette) === (SCHEMES.findIndex((s) => s.colors === defs[i].palette) + 1) % SCHEMES.length);
    expect(inOrder).toBe(false);
    expect(dailyDef(days[5])).toEqual(dailyDef(days[5]));
  });

  test('days before SMALL_DAILY_FROM keep their old boards (the server re-checks past days)', () => {
    expect(dailyDef('2026-12-07').rows.length).toBe(3); // a Monday: 3 by 3, old rules
    expect(dailyDef('2026-12-05').rows.length).toBe(5); // a Saturday: 5 by 5, old rules
  });

  test('one Classic board per weekday (before SMALL_DAILY_FROM)', () => {
    // 2026-11-29 is a Sunday.
    const week = Array.from({ length: 7 }, (_, i) => dailyDef(utcDayString(Date.UTC(2026, 10, 29 + i))));
    expect(week.map((d) => d.rows.length)).toEqual([3, 3, 4, 3, 4, 4, 5]);
    for (const d of week) {
      expect(d.shape).toBe('square');
      expect(d.hints).toBe(0);
      expect(d.transform).toBeUndefined();
      expect(d.kind).toBeUndefined();
    }
  });

  test('the same seed gives everyone the same, solvable board', () => {
    const def = dailyDef('2026-12-05');
    const a = createRound(def, 987654);
    const b = createRound(def, 987654);
    expect(a).toEqual(b);
    expect(a.tiles).toHaveLength(tileCount(def));
    expect(checkBoard(a, a.target).every(Boolean)).toBe(true);
  });

  test('time until the next puzzle', () => {
    expect(msUntilNextDaily(Date.UTC(2026, 10, 29, 23, 0, 0))).toBe(60 * 60 * 1000);
  });
});

describe('Rings', () => {
  const def = ringsDef('2026-12-10');

  test('three rings of eight slices, the four colors twice each', () => {
    expect(def.shape).toBe('ring');
    expect(tileCount(def)).toBe(RINGS);
    expect(def.palette).toHaveLength(RING_SLICES);
    for (const c of new Set(def.palette)) expect(def.palette.filter((x) => x === c)).toHaveLength(2);
  });

  test('every ring has only one right turn, and the answer solves the board', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const r = createRound(def, seed);
      expect(checkBoard(r, r.target).every(Boolean)).toBe(true);
      for (const t of r.tiles) {
        expect(hasTurnSymmetry(t)).toBe(false);
        // No other turn shows the same colors as the right one.
        const right = lookOf(t, 0).join();
        for (let k = 1; k < RING_SLICES; k++) expect(lookOf(t, k).join()).not.toBe(right);
      }
      // The start never has a ring already right.
      expect(r.start.some((s, i) => s === r.target[i])).toBe(false);
    }
  });

  test('the same day and seed build the same rings', () => {
    expect(createRound(def, 77)).toEqual(createRound(ringsDef('2026-12-10'), 77));
  });

  test('not the Daily yet: only the preview plays it', () => {
    expect(RINGS_DAILY_FROM).toBeNull();
    expect(dailyDef('2027-01-01').shape).toBe('square');
  });
});

describe('Spinning quarters', () => {
  const def = quartersDef('2026-12-10');

  test('four blocks of four squares, each square with the four colors once', () => {
    expect(tileCount(def)).toBe(4);
    const r = createRound(def, 3);
    for (const block of r.tiles) {
      expect(block).toHaveLength(16);
      for (let s = 0; s < 4; s++) expect([...block.slice(s * 4, s * 4 + 4)].sort()).toEqual([...def.palette].sort());
    }
  });

  test('a quarter turn moves each square one spot clockwise and turns it', () => {
    const block = createRound(def, 4).tiles[0];
    const once = quadLook(block, 1);
    // The top-left square moves to the top-right spot, turned once.
    expect(once.slice(4, 8)).toEqual(lookOf(block.slice(0, 4), 1));
    // The bottom-left square moves to the top-left spot.
    expect(once.slice(0, 4)).toEqual(lookOf(block.slice(12, 16), 1));
    expect(quadLook(block, 4)).toEqual(block);
  });

  test('only one right turn per block, the answer solves it, and at most one block starts right', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const r = createRound(def, seed);
      for (const block of r.tiles) for (const k of [1, 2, 3]) expect(quadLook(block, k).join()).not.toBe(block.join());
      expect(checkBoard(r, r.target).every(Boolean)).toBe(true);
      expect(r.start.filter((s, i) => s === r.target[i]).length).toBeLessThanOrEqual(1);
    }
  });
});