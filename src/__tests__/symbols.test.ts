import { describe, expect, test } from '@jest/globals';
import { COLORS } from '../game';
import { DEFAULT_META, mergeMeta } from '../meta';
import { SCHEMES } from '../palettes';
import { contrast, inkFor, polygonSpot, squareSpots, SYMBOL_KINDS, symbolFor, symbolIndexMap } from '../symbols';

describe('tile symbols', () => {
  test('six different shapes', () => {
    expect(new Set(SYMBOL_KINDS).size).toBe(6);
    expect(symbolFor(0)).toBe('circle');
    expect(symbolFor(6)).toBe('circle'); // wraps around instead of failing
    expect(symbolFor(-1)).toBe(SYMBOL_KINDS[5]);
  });

  test.each(SCHEMES.map((s) => [s.name, s] as const))('%s: every color of the board gets a different shape', (_n, s) => {
    const map = symbolIndexMap(s.colors);
    const shapes = s.colors.map((c) => symbolFor(map[c]));
    expect(new Set(shapes).size).toBe(4);
  });

  test('a six-color board (Flower, Honeycomb) gets six different shapes', () => {
    const map = symbolIndexMap(['red', 'orange', 'yellow', 'green', 'blue', 'purple']);
    expect(new Set(Object.values(map).map(symbolFor)).size).toBe(6);
  });

  test('square tile: one symbol per wedge, each pointing away from the middle', () => {
    const spots = squareSpots(60);
    expect(spots.map((s) => s.angle)).toEqual([0, 90, 180, 270]);
    // top, right, bottom, left of the tile
    expect(spots[0]).toMatchObject({ x: 30, y: 10 });
    expect(spots[1]).toMatchObject({ x: 50, y: 30 });
    expect(spots[2]).toMatchObject({ x: 30, y: 50 });
    expect(spots[3]).toMatchObject({ x: 10, y: 30 });
  });

  test('polygon wedge: sits between its corners and faces away from the center', () => {
    const c = { x: 50, y: 50 };
    // a wedge to the right of the center
    const right = polygonSpot([c, { x: 90, y: 30 }, { x: 90, y: 70 }], c);
    expect(right.angle).toBeCloseTo(90, 5);
    expect(right.y).toBeCloseTo(50, 5);
    expect(right.x).toBeGreaterThan(50);
    // a wedge above the center
    expect(polygonSpot([c, { x: 30, y: 10 }, { x: 70, y: 10 }], c).angle).toBeCloseTo(0, 5);
    // pushing outward moves it away from the center along the same direction
    const far = polygonSpot([c, { x: 90, y: 30 }, { x: 90, y: 70 }], c, 1.5);
    expect(far.x - 50).toBeCloseTo((right.x - 50) * 1.5, 5);
    expect(far.angle).toBeCloseTo(90, 5);
  });

  test('every color has a readable ink: at least 4 to 1 contrast, with the opposite as outline', () => {
    for (const hex of Object.values(COLORS)) {
      const ink = inkFor(hex);
      expect(contrast(ink.fill, hex)).toBeGreaterThanOrEqual(4);
      expect(ink.stroke).not.toBe(ink.fill);
    }
  });

  test('light colors get dark ink, dark colors get white ink', () => {
    expect(inkFor(COLORS.cream).fill).toBe('#2B1A0E');
    expect(inkFor(COLORS.yellow).fill).toBe('#2B1A0E');
    expect(inkFor(COLORS.navy).fill).toBe('#FFFFFF');
    expect(inkFor(COLORS.maroon).fill).toBe('#FFFFFF');
  });
});

describe('settings for symbols and silent mode', () => {
  test('new settings start off, and old saves get them filled in', () => {
    expect(DEFAULT_META.settings.symbols).toBe(false);
    expect(DEFAULT_META.settings.soundOnSilent).toBe(false); // the phone's silent switch wins
    const old = mergeMeta({ settings: { haptics: false, sound: true, symbols: true, notify: DEFAULT_META.settings.notify } } as never);
    expect(old.settings.symbols).toBe(true); // kept
    expect(old.settings.haptics).toBe(false); // kept
    expect(old.settings.soundOnSilent).toBe(false); // added
  });
});
