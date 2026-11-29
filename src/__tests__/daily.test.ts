import { describe, expect, test } from '@jest/globals';
import { checkBoard, createRound, tileCount } from '../game';
import { dailyDef, msUntilNextDaily, utcDayString } from '../daily';

describe('Daily puzzle', () => {
  test('changes at 00:00 UTC', () => {
    expect(utcDayString(Date.UTC(2026, 10, 29, 23, 59, 59))).toBe('2026-11-29');
    expect(utcDayString(Date.UTC(2026, 10, 30, 0, 0, 0))).toBe('2026-11-30');
  });

  test('one Classic board per weekday', () => {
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
