import { describe, expect, test } from '@jest/globals';
import { COLORS } from '../game';
import { CLASSIC, randomSchemeIndex, SCHEMES, SCHEMES3, SCHEMES6, schemeForDay, schemesFor, SUNSET } from '../palettes';
import { GAME_GOAL, GROUPS, levelDef, LEVELS, PALETTES, tierDef, tierOf, TIERS, WARM_UP_GOAL } from '../levels';

// ---- Color distance (CIE Lab, "delta E"): about 20 is easy to tell apart, under 10 is hard ----
const lin = (c: number) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
function lab([r, g, b]: number[]) {
  const [R, G, B] = [r, g, b].map(lin);
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047);
  const y = f(0.2126 * R + 0.7152 * G + 0.0722 * B);
  const z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const deltaE = (a: number[], b: number[]) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]));

// Color-vision deficiency simulations (Machado et al. 2009, full severity), on linear RGB.
const PROTAN = [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]];
const DEUTAN = [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]];
const simulate = (m: number[][], c: number[]) => {
  const l = c.map(lin);
  return m.map((row) => {
    const v = Math.min(1, Math.max(0, row[0] * l[0] + row[1] * l[1] + row[2] * l[2]));
    return 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
  });
};

/** The smallest distance between any two colors of a scheme, after `view` changes how they look. */
function closestPair(names: string[], view: (c: number[]) => number[] = (c) => c) {
  const cs = names.map((n) => view(rgb(COLORS[n as keyof typeof COLORS])));
  let min = Infinity;
  for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) min = Math.min(min, deltaE(cs[i], cs[j]));
  return min;
}

describe('four-color schemes', () => {
  test('there are 12: Classic and Sunset stay first (saved games point at them by position)', () => {
    expect(SCHEMES).toHaveLength(12);
    expect(SCHEMES[0].colors).toEqual(['red', 'blue', 'yellow', 'green']);
    expect(SCHEMES[1].colors).toEqual(['orange', 'purple', 'teal', 'pink']);
    expect(CLASSIC).toBe(SCHEMES[0].colors);
    expect(SUNSET).toBe(SCHEMES[1].colors);
    expect(PALETTES).toBe(SCHEMES);
  });

  test.each(SCHEMES.map((s) => [s.name, s] as const))('%s: four different, defined colors', (_n, s) => {
    expect(s.colors).toHaveLength(4);
    expect(new Set(s.colors).size).toBe(4);
    for (const c of s.colors) expect(COLORS[c]).toMatch(/^#[0-9A-F]{6}$/i);
  });

  test('every scheme has its own name, id and set of colors', () => {
    expect(new Set(SCHEMES.map((s) => s.name)).size).toBe(SCHEMES.length);
    expect(new Set(SCHEMES.map((s) => s.id)).size).toBe(SCHEMES.length);
    expect(new Set(SCHEMES.map((s) => [...s.colors].sort().join())).size).toBe(SCHEMES.length);
  });

  test.each(SCHEMES.map((s) => [s.name, s] as const))('%s: colors are easy to tell apart', (_n, s) => {
    expect(closestPair(s.colors)).toBeGreaterThanOrEqual(30);
  });

  test.each(SCHEMES.map((s) => [s.name, s] as const))('%s: still readable with red-green color blindness', (_n, s) => {
    expect(closestPair(s.colors, (c) => simulate(PROTAN, c))).toBeGreaterThanOrEqual(9);
    expect(closestPair(s.colors, (c) => simulate(DEUTAN, c))).toBeGreaterThanOrEqual(9);
  });
});

describe.each([
  ['three-color', SCHEMES3, 3],
  ['six-color', SCHEMES6, 6],
] as const)('%s sets', (_k, sets, n) => {
  test('the original colors stay first; every set has its own name, id and colors', () => {
    expect(sets[0].colors).toEqual(n === 3 ? ['red', 'yellow', 'blue'] : ['red', 'orange', 'yellow', 'green', 'blue', 'purple']);
    expect(new Set(sets.map((s) => s.id)).size).toBe(sets.length);
    expect(new Set(sets.map((s) => [...s.colors].sort().join())).size).toBe(sets.length);
    for (const s of sets) {
      expect(s.colors).toHaveLength(n);
      expect(new Set(s.colors).size).toBe(n);
    }
  });

  // Six colors can't be as far apart as four, so they must be at least as clear as the Rainbow
  // the game always had; three-color sets meet the same bar as the four-color ones.
  const [plain, cvd] = n === 3 ? [30, 9] : [28.5, 9];
  test.each(sets.map((s) => [s.name, s] as const))('%s: easy to tell apart, also with red-green color blindness', (_name, s) => {
    expect(closestPair(s.colors)).toBeGreaterThanOrEqual(plain);
    expect(closestPair(s.colors, (c) => simulate(PROTAN, c))).toBeGreaterThanOrEqual(cvd);
    expect(closestPair(s.colors, (c) => simulate(DEUTAN, c))).toBeGreaterThanOrEqual(cvd);
  });
});

describe('where schemes are used', () => {
  test('a Classic board uses the scheme it is given, wrapping around the list', () => {
    expect(tierDef(tierOf(3), 0).palette).toEqual(CLASSIC);
    expect(tierDef(tierOf(4), 3).palette).toEqual(SCHEMES[3].colors);
    expect(tierDef(tierOf(4), SCHEMES.length).palette).toEqual(CLASSIC);
  });

  test('every Shape and Twist takes a color set with its own number of colors', () => {
    for (const l of LEVELS) {
      const sets = schemesFor(l.palette.length);
      expect(sets.length).toBeGreaterThan(4);
      expect(levelDef(l, 2).palette).toEqual(sets[2].colors);
      expect(levelDef(l, 2).palette).toHaveLength(l.palette.length);
      expect(levelDef(l, 2).scheme).toBe(sets[2].name);
      // Index 0 is the level's original colors.
      expect(levelDef(l, 0).palette).toEqual(l.palette);
    }
    expect(levelDef(LEVELS.find((l) => l.title === 'Cubes')!, 1).palette).toEqual(SCHEMES3[1].colors);
    expect(levelDef(LEVELS.find((l) => l.title === 'Flower')!, 1).palette).toEqual(SCHEMES6[1].colors);
  });

  test('the Heart is gone, and every game collects 50 stars except the 2 by 2 warm-up', () => {
    expect(LEVELS.map((l) => l.title)).not.toContain('Heart');
    expect(GROUPS.flatMap((g) => g.ids).every((id) => LEVELS.some((l) => l.id === id))).toBe(true);
    expect(GAME_GOAL).toBe(50);
    expect(TIERS.map((t) => [t.size, t.goal])).toEqual([[2, WARM_UP_GOAL], [3, 50], [4, 50]]);
  });

  test('the Daily puzzle: a different scheme every day, the same for everyone', () => {
    const days = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10));
    expect(new Set(days.map((d) => schemeForDay(d).id)).size).toBe(12);
    expect(schemeForDay('2026-12-05')).toBe(schemeForDay('2026-12-05'));
    // 12 days later the cycle starts again
    expect(schemeForDay('2026-12-13')).toBe(schemeForDay('2026-12-01'));
  });

  test('two games in a row never get the same random scheme', () => {
    for (let i = 0; i < 300; i++) {
      const prev = i % SCHEMES.length;
      const next = randomSchemeIndex(prev, Math.random);
      expect(next).not.toBe(prev);
      expect(next).toBeGreaterThanOrEqual(0);
      expect(next).toBeLessThan(SCHEMES.length);
    }
  });
});
