import { describe, expect, test } from '@jest/globals';
import { byScore, leagueRoundDef, weekInfo, zoneSizes } from '../leagueRules';
import { survivalDef } from '../levels';
import { suggestName } from '../names';
import { nameProblem } from '../SignIn';

describe('League week', () => {
  test('weeks run Sunday 00:00 to Saturday 23:59:59 UTC', () => {
    const sat = weekInfo(Date.UTC(2026, 10, 28, 23, 59, 59)); // Saturday
    const sun = weekInfo(Date.UTC(2026, 10, 29, 0, 0, 0)); // Sunday
    expect(sun.number).toBe(sat.number + 1);
    expect(new Date(sun.startsAt).getUTCDay()).toBe(0);
    expect(sun.id).toBe(`W${sun.number}`);
  });

  test('a season is 4 weeks', () => {
    expect(weekInfo(Date.UTC(2026, 0, 4)).season).toBe(1); // week 1
    expect(weekInfo(Date.UTC(2026, 0, 25)).season).toBe(1); // week 4
    expect(weekInfo(Date.UTC(2026, 1, 1)).season).toBe(2); // week 5
  });

  test('standings: more rounds first, then the faster time', () => {
    const list = [
      { rounds: 5, ms: 9000 },
      { rounds: 7, ms: 20000 },
      { rounds: 5, ms: 4000 },
    ].sort(byScore);
    expect(list).toEqual([
      { rounds: 7, ms: 20000 },
      { rounds: 5, ms: 4000 },
      { rounds: 5, ms: 9000 },
    ]);
  });

  test.each([
    [30, 5, 5],
    [12, 2, 2],
    [6, 1, 1],
    [3, 1, 0],
    [1, 1, 0],
    [0, 0, 0],
  ])('a division of %i: %i move up, %i move down (the same rule as the server)', (size, up, down) => {
    expect(zoneSizes(size)).toEqual({ up, down });
  });

  test('League Runs use the Survival boards', () => {
    for (const n of [1, 4, 10, 15]) {
      const a = leagueRoundDef(n);
      const b = survivalDef(n, 'league');
      expect(a.rows).toEqual(b.rows);
      expect(a.seconds).toBe(b.seconds);
      expect(a.hints).toBe(0);
    }
  });
});

describe('display names', () => {
  test.each([
    ['Ab', 'At least 3 characters.'],
    ['ThisNameIsWayTooLong', 'At most 16 characters.'],
    ['Maple_Fox', 'Letters, numbers and spaces only.'],
    ['Admin Pro', 'Please choose a different name.'],
    ['T w i r l y', 'Please choose a different name.'],
  ])('%s → %s', (name, problem) => {
    expect(nameProblem(name)).toBe(problem);
  });

  test('good names pass', () => {
    expect(nameProblem('Maple Fox')).toBeNull();
    expect(nameProblem('OakSpin42')).toBeNull();
  });

  test('suggested names follow the rules', () => {
    for (let seed = 1; seed < 50; seed++) expect(nameProblem(suggestName(seed))).toBeNull();
  });
});
