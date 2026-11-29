import { describe, expect, test } from '@jest/globals';
import { byScore, sampleDivision, weekInfo } from '../leagueData';
import { nameProblem } from '../SignIn';

describe('League week', () => {
  test('weeks run Sunday 00:00 to Saturday 23:59:59 UTC', () => {
    const sat = weekInfo(Date.UTC(2026, 10, 28, 23, 59, 59)); // Saturday
    const sun = weekInfo(Date.UTC(2026, 10, 29, 0, 0, 0)); // Sunday
    expect(sun.number).toBe(sat.number + 1);
    expect(new Date(sun.startsAt).getUTCDay()).toBe(0);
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

  test('a sample division has 30 players with you in it, and stays the same for the week', () => {
    const you = { name: 'Maple Fox', title: null, best: { rounds: 6, ms: 30000 }, trophies: [], weeks: 2 };
    const a = sampleDivision('2026-W48', 'Oak', you);
    const b = sampleDivision('2026-W48', 'Oak', you);
    expect(a).toHaveLength(30);
    expect(a.filter((p) => p.you)).toHaveLength(1);
    expect(a.map((p) => p.name)).toEqual(b.map((p) => p.name));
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
});
