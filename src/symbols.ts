// Tile symbols (Settings → Accessibility → Tile symbols): a small shape on every color wedge, so
// color-blind players can tell colors apart by shape. Pure helpers with no app imports, so they're
// easy to test. Drawing is in SymbolMark.tsx.
import type { ColorName } from './game';

/** The shapes, in the order they're handed out: the first color of a board gets the circle, and so on. */
export const SYMBOL_KINDS = ['circle', 'triangle', 'square', 'cross', 'star', 'diamond'] as const;
export type SymbolKind = (typeof SYMBOL_KINDS)[number];

/** Where a symbol sits on a tile: its middle, and which way it points (degrees clockwise from "up"). */
export type Spot = { x: number; y: number; angle: number };

/**
 * Each color of a board gets its own shape. The shape follows the color (not the position), so it
 * moves with the wedge when a tile turns, and the same color has the same shape on every tile.
 * Boards have 3, 4 or 6 colors, all different, so the first 3, 4 or 6 shapes are used.
 */
export function symbolIndexMap(palette: ColorName[]): Record<string, number> {
  return Object.fromEntries(palette.map((c, i) => [c, i]));
}

export function symbolFor(index: number): SymbolKind {
  return SYMBOL_KINDS[((index % SYMBOL_KINDS.length) + SYMBOL_KINDS.length) % SYMBOL_KINDS.length];
}

/** The four wedges of a square tile (top, right, bottom, left): the middle of each triangle. */
export function squareSpots(w: number): Spot[] {
  return [
    { x: w / 2, y: w / 6, angle: 0 },
    { x: (5 * w) / 6, y: w / 2, angle: 90 },
    { x: w / 2, y: (5 * w) / 6, angle: 180 },
    { x: w / 6, y: w / 2, angle: 270 },
  ];
}

/**
 * A wedge drawn as a polygon around `center` (hexagon, triangle or cube face): the middle of its
 * corners, pushed outward by `reach` (1 = the exact middle), pointing away from the center.
 */
export function polygonSpot(points: { x: number; y: number }[], center: { x: number; y: number }, reach = 1): Spot {
  const mx = points.reduce((s, p) => s + p.x, 0) / points.length;
  const my = points.reduce((s, p) => s + p.y, 0) / points.length;
  const dx = (mx - center.x) * reach;
  const dy = (my - center.y) * reach;
  const angle = (Math.atan2(dx, -dy) * 180) / Math.PI; // 0 = up, 90 = right
  return { x: center.x + dx, y: center.y + dy, angle: (angle + 360) % 360 };
}

// ---- Readable ink on any color ----

const DARK = '#2B1A0E';
const LIGHT = '#FFFFFF';
const lin = (c: number) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** WCAG contrast ratio between two colors (1 to 21). */
export function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** White or dark brown, whichever reads better on the wedge color, with the other as a thin outline. */
export function inkFor(wedgeHex: string): { fill: string; stroke: string } {
  const light = contrast(LIGHT, wedgeHex) >= contrast(DARK, wedgeHex);
  return light ? { fill: LIGHT, stroke: DARK } : { fill: DARK, stroke: LIGHT };
}
