import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { LevelDef } from './game';

/** Content never gets wider than this, so tablets and desktop browsers show a centered column. */
export const MAX_WIDTH = 560;

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Usable size of the screen: width capped to the column, height minus notch / status bar / home bar. */
export function useFit() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const w = Math.min(width, MAX_WIDTH);
  const h = height - insets.top - insets.bottom;
  return { w, h, insets, compact: h < 700 };
}

/** Board height divided by board width, for any shape. */
export function boardAspect(def: LevelDef) {
  if (def.shape === 'ring') return 1;
  const R = def.rows.length;
  const C = def.mask ? def.mask[0].length : Math.max(...def.rows);
  if (def.shape === 'tri') {
    // Pyramid: widest row spans (C+1)/2 sides; each row is one triangle height (√3/2 of a side).
    return (R * Math.sqrt(3)) / 2 / ((C + 1) / 2);
  }
  if (def.shape === 'hex') {
    const tileH = 2 / Math.sqrt(3); // per unit of tile width
    return ((R - 1) * 0.75 * tileH + tileH) / C;
  }
  return R / C;
}

/**
 * Biggest board width that fits: limited by the column width (minus tray + margins)
 * and by the height left after the screen's other parts (`reserved`).
 */
export function fitBoard(def: LevelDef, w: number, h: number, reserved: number) {
  // A triangle tray is wider and taller around its board than the rectangular one.
  const tri = def.shape === 'tri';
  const byWidth = w - 40 - (tri ? 66 : 30);
  const byHeight = (h - reserved - (tri ? 30 : 0)) / boardAspect(def);
  return Math.round(clamp(Math.min(byWidth, byHeight), 160, 520));
}

// ---------- Board geometry (shared by the board and its tray) ----------

/**
 * Tile box size. Hexagons are pointy-top (taller than wide). Triangles sit in a square box
 * centered on their middle point, so a 120° turn spins them in place.
 */
export const tileHeight = (shape: LevelDef['shape'], width: number) =>
  shape === 'hex' ? (width * 2) / Math.sqrt(3) : width;

export type Pos = { x: number; y: number; down?: boolean };

/** Where every tile goes on a board of the given width, the tile box size, and the board height. */
export function boardLayout(def: LevelDef, width: number) {
  if (def.shape === 'ring') return ringLayout(def.rows.length, width);
  return def.shape === 'tri' ? triLayout(def.rows, width) : gridLayout(def, width);
}

/** Rings: every ring's box is the whole round board, so it turns around the board's middle. */
export function ringLayout(count: number, width: number) {
  return { tiles: Array.from({ length: count }, (): Pos => ({ x: 0, y: 0 })), tileW: width, boardH: width };
}

/**
 * Inner and outer radius of ring `i` (0 = innermost), as parts of the board's radius. The middle
 * (RING_HUB) is a wooden hub; a thin groove separates the rings.
 */
export const RING_HUB = 0.24;
export function ringBand(i: number, count: number) {
  const step = (1 - RING_HUB) / count;
  const gap = 0.018;
  return { inner: RING_HUB + i * step + gap / 2, outer: RING_HUB + (i + 1) * step - gap / 2 };
}


/** Squares in a plain grid; hexagons in offset rows that nest 3/4 of a tile into each other. */
export function gridLayout(def: Pick<LevelDef, 'shape' | 'rows' | 'mask'>, width: number) {
  const { shape, rows, mask } = def;
  const maxCols = mask ? mask[0].length : Math.max(...rows);
  // Spinning quarters: a wider space between blocks, so you can see which squares spin together.
  const gap = width * (shape === 'quad' ? 0.045 : 0.015);
  const tileW = (width - gap * (maxCols - 1)) / maxCols;
  const tileH = tileHeight(shape, tileW);
  const rowStep = shape === 'hex' ? tileH * 0.75 + gap * 0.87 : tileH + gap;
  const tiles: Pos[] = [];
  if (mask) {
    // Custom outline (e.g. heart): a tile wherever the mask has an X, row by row.
    mask.forEach((line, r) =>
      [...line].forEach((ch, c) => {
        if (ch === 'X') tiles.push({ x: c * (tileW + gap), y: r * rowStep });
      }),
    );
    return { tiles, tileW, boardH: (mask.length - 1) * rowStep + tileH };
  }
  rows.forEach((n, r) => {
    const rowW = n * tileW + (n - 1) * gap;
    const x0 = (width - rowW) / 2;
    for (let c = 0; c < n; c++) tiles.push({ x: x0 + c * (tileW + gap), y: r * rowStep });
  });
  return { tiles, tileW, boardH: (rows.length - 1) * rowStep + tileH };
}

/**
 * Triangle pyramid: row r holds rows[r] triangles, alternating point-up / point-down.
 * Each tile box is centered on its triangle's middle point (see Tile), and side s is chosen
 * so the widest row fills the board.
 */
export function triLayout(rows: number[], width: number) {
  const maxN = Math.max(...rows);
  const s = width / ((maxN + 1) / 2);
  const rowH = (s * Math.sqrt(3)) / 2;
  const box = (2 * s) / Math.sqrt(3);
  const tiles: Pos[] = [];
  rows.forEach((n, r) => {
    const x0 = (width - ((n + 1) / 2) * s) / 2;
    for (let c = 0; c < n; c++) {
      const down = c % 2 === 1;
      const cx = x0 + ((c + 1) * s) / 2;
      const cy = r * rowH + (down ? rowH / 3 : (2 * rowH) / 3);
      tiles.push({ x: cx - box / 2, y: cy - box / 2, down });
    }
  });
  return { tiles, tileW: box, boardH: rows.length * rowH };
}
