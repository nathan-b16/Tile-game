import { describe, expect, test } from '@jest/globals';
import { CupEntry, cupInfo, cupMode, cupPlayers, cupView, matchWinner, sampleRun } from '../cup';
import { checkBoard, createRound, tileCount } from '../game';
import { CUP_STEPS, cupBoardDef, cupFinalDef } from '../levels';

const YOU = { name: 'Maple Fox', banner: 'space', title: null, trophies: [] };
const WEEK48_START = Date.UTC(2026, 10, 29); // Sunday 2026-11-29, week 48 (an even week = Cup week)

describe('Cup boards', () => {
  test('every 5 boards cleared the board grows: 3×3 → 3×4 → 4×4 → 4×5 → 5×5, then stays 5×5', () => {
    const size = (n: number) => `${cupBoardDef(n).rows[0]}x${cupBoardDef(n).rows.length}`;
    expect([1, 5, 6, 10, 11, 15, 16, 20, 21, 40].map(size)).toEqual(['3x3', '3x3', '3x4', '3x4', '4x4', '4x4', '4x5', '4x5', '5x5', '5x5']);
  });

  test('look time: 10 s, 10 s, then +5 s with each new square size (15 s for 4×4, 20 s for 5×5)', () => {
    expect(CUP_STEPS.map((s) => s[2])).toEqual([10, 10, 15, 15, 20]);
    expect(cupBoardDef(11).seconds).toBe(15);
    expect(cupBoardDef(99).seconds).toBe(20);
  });

  test('each board has a different color set than the one before', () => {
    for (let n = 1; n < 30; n++) expect(cupBoardDef(n).palette).not.toEqual(cupBoardDef(n + 1).palette);
  });

  test('the Final is a 16-hexagon Honeycomb, 15 seconds, and builds a solvable board', () => {
    const def = cupFinalDef();
    expect(def.shape).toBe('hex');
    expect(tileCount(def)).toBe(16);
    expect(def.seconds).toBe(15);
    const r = createRound(def, 7);
    expect(checkBoard(r, r.target).every(Boolean)).toBe(true);
    expect(cupMode(4)).toBe('cupFinal');
    expect(cupMode(1)).toBe('cup');
  });
});

describe('Cup schedule', () => {
  test('every second League week is a Cup week', () => {
    expect(cupInfo(WEEK48_START + 1000).running).toBe(true);
    expect(cupInfo(WEEK48_START + 7 * 86400000 + 1000).running).toBe(false);
  });
  test('rounds: Sun–Mon, Tue–Wed, Thu–Fri, Final and 3rd place on Saturday', () => {
    const c = cupInfo(WEEK48_START + 1000);
    const day = (t: number) => new Date(t).getUTCDay();
    expect([1, 2, 3, 4].map((r) => day(c.roundStartsAt(r as 1)))).toEqual([0, 2, 4, 6]);
    expect(c.roundEndsAt(4)).toBe(c.endsAt - 3600000); // the Final closes exactly 1 hour before the Cup is over
    expect(c.roundEndsAt(5)).toBe(c.endsAt - 3600000);
    expect(c.endsAt).toBe(c.startsAt + 7 * 86400000);
  });
});

describe('players and matches', () => {
  test('12 seeded players, with you at your seed', () => {
    const p = cupPlayers(24, { seed: 7, ...YOU });
    expect(p).toHaveLength(12);
    expect(p.map((x) => x.seed)).toEqual([...Array(12).keys()].map((i) => i + 1));
    expect(p[6]).toMatchObject({ name: 'Maple Fox', you: true });
    expect(p.filter((x) => x.you)).toHaveLength(1);
  });

  test('most boards wins, then the faster time, then the higher seed', () => {
    const [a, b] = cupPlayers(24, null);
    expect(matchWinner(a, { rounds: 8, ms: 50000 }, b, { rounds: 9, ms: 90000 })).toBe(b);
    expect(matchWinner(a, { rounds: 9, ms: 80000 }, b, { rounds: 9, ms: 90000 })).toBe(a);
    expect(matchWinner(b, { rounds: 9, ms: 80000 }, a, { rounds: 9, ms: 80000 })).toBe(a); // seed 1 beats seed 2 on a full tie
  });

  test('sample players play the growing boards: better players clear more, bigger boards take longer', () => {
    const players = cupPlayers(24, null);
    const avg = (p: (typeof players)[number]) => {
      const runs = [1, 2, 3].map((r) => sampleRun(24, p, r as 1));
      return runs.reduce((a, r) => a + r.rounds, 0) / runs.length;
    };
    const strong = [...players].sort((a, b) => b.skill - a.skill).slice(0, 3);
    const weak = [...players].sort((a, b) => a.skill - b.skill).slice(0, 3);
    expect(strong.reduce((a, p) => a + avg(p), 0)).toBeGreaterThan(weak.reduce((a, p) => a + avg(p), 0));
    // Time per board grows with the board: a long run averages more than 3×3 boards do.
    for (const p of players) {
      const run = sampleRun(24, p, 1);
      if (run.rounds > 20) expect(run.ms / run.rounds).toBeGreaterThan(9 * 420);
      expect(run.rounds).toBeLessThanOrEqual(80);
    }
  });

  test('sample runs are the same every time for the same Cup', () => {
    const p = cupPlayers(24, null)[3];
    expect(sampleRun(24, p, 2)).toEqual(sampleRun(24, p, 2));
  });
});

describe('the bracket', () => {
  test('a finished Cup: 4 + 4 + 2 matches, a Final and a 3rd-place match, one champion', () => {
    const v = cupView(null, YOU, WEEK48_START + 7 * 86400000 + 1000); // the week after: Cup 24 is over
    expect(v.number).toBe(24);
    expect(v.matches.map((m) => m.round)).toEqual([1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 4, 5]);
    expect(v.matches.every((m) => m.status === 'done')).toBe(true);
    expect(v.champion).not.toBeNull();
    // Round 1 pairs, and the top 4 seeds wait in the quarter-finals.
    expect(v.matches.slice(0, 4).map((m) => [m.a!.seed, m.b!.seed])).toEqual([[5, 12], [8, 9], [6, 11], [7, 10]]);
    expect(v.matches.slice(4, 8).map((m) => m.a!.seed)).toEqual([1, 4, 3, 2]);
    // Winners go on, the semi-final losers meet for 3rd place.
    const [sf1, sf2, final, third] = v.matches.slice(8);
    expect([final.a, final.b]).toEqual([sf1.winner, sf2.winner]);
    expect([third.a, third.b]).toEqual([sf1.loser, sf2.loser]);
  });

  test('on Monday of a Cup week, Round 1 is being played and later rounds wait', () => {
    const v = cupView(null, YOU, WEEK48_START + 1.5 * 86400000);
    expect(v.matches.slice(0, 4).every((m) => m.status !== 'waiting')).toBe(true);
    expect(v.matches.slice(8).every((m) => m.status === 'waiting')).toBe(true);
  });

  test('testing: you play through the whole Cup; your opponent is hidden until you play', () => {
    const entry: CupEntry = { number: 24, seed: 6, runs: {}, test: true };
    let v = cupView(entry, YOU, WEEK48_START);
    expect(v.yourMatch?.round).toBe(1);
    expect(v.yourMatch?.b?.seed).toBe(11);
    expect(v.yourMatch?.rb).toBeNull(); // hidden until you've played
    // You win every match with a huge run.
    for (let i = 0; i < 4 && v.yourMatch; i++) {
      entry.runs[v.yourMatch.round] = { rounds: 99, ms: 1000 };
      v = cupView(entry, YOU, WEEK48_START);
    }
    expect(v.yourResult).toBe('champion');
    expect(v.champion?.you).toBe(true);
    expect(Object.keys(entry.runs).sort()).toEqual(['1', '2', '3', '4']);
  });

  test('testing: lose a semi-final and you play for 3rd place', () => {
    const entry: CupEntry = { number: 24, seed: 1, runs: { 2: { rounds: 99, ms: 1 } }, test: true };
    let v = cupView(entry, YOU, WEEK48_START);
    expect(v.yourMatch?.round).toBe(3);
    entry.runs[3] = { rounds: 0, ms: 0 };
    v = cupView(entry, YOU, WEEK48_START);
    expect(v.yourMatch?.round).toBe(5);
    entry.runs[5] = { rounds: 99, ms: 1 };
    v = cupView(entry, YOU, WEEK48_START);
    expect(v.yourResult).toBe('third');
    expect(v.champion?.you).toBeFalsy();
  });

  test('testing: losing in Round 1 ends your Cup and the rest finishes', () => {
    const entry: CupEntry = { number: 24, seed: 12, runs: { 1: { rounds: 0, ms: 0 } }, test: true };
    const v = cupView(entry, YOU, WEEK48_START);
    expect(v.yourResult).toBe('out');
    expect(v.yourMatch).toBeNull();
    expect(v.matches.every((m) => m.status === 'done')).toBe(true);
  });
});

describe('walkovers (the defense rule)', () => {
  const ROUND1_OVER = WEEK48_START + 2 * 86400000 + 1000;
  const QF_OVER = WEEK48_START + 4 * 86400000 + 1000;

  test('your opponent did not play in time: you go through', () => {
    const entry: CupEntry = { number: 24, seed: 6, runs: { 1: { rounds: 2, ms: 9000 } }, test: false };
    const v = cupView(entry, YOU, ROUND1_OVER, { noShow: (seed, r) => seed === 11 && r === 1 });
    const m = v.matches.find((x) => x.id === 'r1c')!;
    expect(m.winner?.you).toBe(true);
    expect(m.walkover).toBe('noShow');
  });

  test('you did not play in time: you are out, even if the opponent cleared 0 boards', () => {
    const entry: CupEntry = { number: 24, seed: 6, runs: {}, test: false };
    const v = cupView(entry, YOU, ROUND1_OVER);
    const m = v.matches.find((x) => x.id === 'r1c')!;
    expect(m.winner?.seed).toBe(11);
    expect(v.yourResult).toBe('out');
  });

  test('neither played: nobody goes through, and the waiting player moves on when the next round ends', () => {
    const noShow = (seed: number, r: number) => (seed === 8 || seed === 9) && r === 1;
    // During the quarter-finals, seed 1 has no opponent and waits.
    let v = cupView(null, YOU, ROUND1_OVER, { noShow });
    expect(v.matches.find((x) => x.id === 'r1b')!.empty).toBe(true);
    const qf1 = v.matches.find((x) => x.id === 'qf1')!;
    expect(qf1.b).toBeNull();
    expect(qf1.status).toBe('open');
    // When the quarter-finals' time is up, seed 1 goes through on their own.
    v = cupView(null, YOU, QF_OVER, { noShow });
    const after = v.matches.find((x) => x.id === 'qf1')!;
    expect(after.winner?.seed).toBe(1);
    expect(after.walkover).toBe('bye');
    expect(v.matches.find((x) => x.id === 'sf1')!.a?.seed).toBe(1);
  });

  test('testing: with no opponent you go through right away', () => {
    const entry: CupEntry = { number: 24, seed: 1, runs: {}, test: true };
    const v = cupView(entry, YOU, WEEK48_START, { noShow: (seed, r) => (seed === 8 || seed === 9) && r === 1 });
    expect(v.matches.find((x) => x.id === 'qf1')!.walkover).toBe('bye');
    expect(v.yourMatch?.round).toBe(3);
  });
});
