import { describe, expect, test } from '@jest/globals';
import { COLORS } from '../game';
import { CLASSIC, randomSchemeIndex, SCHEMES, schemeForDay, SUNSET } from '../palettes';
import { levelDef, LEVELS, PALETTES, tierDef, TIERS } from '../levels';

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

describe('where schemes are used', () => {
  test('a Classic board uses the scheme it is given, wrapping around the list', () => {
    expect(tierDef(TIERS[0], 0).palette).toEqual(CLASSIC);
    expect(tierDef(TIERS[1], 3).palette).toEqual(SCHEMES[3].colors);
    expect(tierDef(TIERS[2], SCHEMES.length).palette).toEqual(CLASSIC);
  });

  test('four-color Shapes and Twists take a scheme; the others keep their own colors', () => {
    const swapped = LEVELS.filter((l) => levelDef(l, 4).palette !== l.palette).map((l) => l.title);
    expect(swapped.sort()).toEqual(['Echo', 'Flash', 'Heart', 'Mirror', 'Spot the Change', 'Turned']);
    for (const l of LEVELS.filter((l) => l.palette.length !== 4)) expect(levelDef(l, 4)).toBe(l);
    expect(levelDef(LEVELS.find((l) => l.title === 'Heart')!, 4).palette).toEqual(SCHEMES[4].colors);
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
