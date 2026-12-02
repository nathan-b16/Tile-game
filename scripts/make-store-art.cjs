// Draws the Google Play feature graphic (1024 x 500): a birch-wood background with a scattered
// pile of painted tiles, each turned a different way, like a board being rebuilt. Same colors and
// tile drawing as the app icon (scripts/make-icons.cjs). No text, so it works in every language.
//
//   node scripts/make-store-art.cjs   → store/feature-graphic.png
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { Buffer } = require('buffer');

const W = 1024;
const H = 500;
const RED = [0xe2, 0x40, 0x2f];
const BLUE = [0x23, 0x61, 0xd3];
const YELLOW = [0xf7, 0xbd, 0x22];
const GREEN = [0x3f, 0x9e, 0x46];
const WEDGES = [RED, BLUE, YELLOW, GREEN]; // top, right, bottom, left
const BIRCH = [0xe6, 0xc0, 0x89];
const BIRCH_DARK = [0xdc, 0xb3, 0x7a];
const TRAY = [0x6b, 0x3f, 0x1d];
const WHITE = [255, 255, 255];
const DOT_EDGE = [0xa8, 0xa8, 0xa8];

/** Fixed pseudo-random numbers 0..1 (same picture every run). */
let seed = 7;
const rand = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};

// Tiles: [center x, center y, side, tilt (radians), quarter turns of the colors]. A 4 x 3 board on
// the right, built neatly, and loose tiles drifting in from the left, tilted and turned.
const tiles = [];
const side = 92;
const gap = 8;
const bx = 600;
const by = 92;
for (let r = 0; r < 3; r++)
  for (let c = 0; c < 4; c++) tiles.push([bx + c * (side + gap) + side / 2, by + r * (side + gap) + side / 2, side, 0, Math.floor(rand() * 4)]);
[
  [110, 140, 84, -0.35],
  [250, 330, 96, 0.28],
  [395, 170, 88, -0.12],
  [150, 400, 70, 0.5],
  [470, 380, 78, -0.4],
  [300, 90, 62, 0.62],
  [60, 270, 58, -0.2],
].forEach(([x, y, s, t]) => tiles.push([x, y, s, t, Math.floor(rand() * 4)]));

/** Color of tile `t` at (x, y), or null. Rounded corners, shading and the center dot like the app. */
function tileColor(t, x, y) {
  const [cx, cy, s, tilt, turns] = t;
  const cos = Math.cos(-tilt);
  const sin = Math.sin(-tilt);
  const u = (x - cx) * cos - (y - cy) * sin;
  const v = (x - cx) * sin + (y - cy) * cos;
  const h = s / 2;
  const radius = s * 0.12;
  if (Math.abs(u) > h || Math.abs(v) > h) return null;
  const qx = Math.max(Math.abs(u) - (h - radius), 0);
  const qy = Math.max(Math.abs(v) - (h - radius), 0);
  if (qx * qx + qy * qy > radius * radius) return null;
  const d = Math.hypot(u, v);
  const dotR = (s * 7) / 72;
  const ring = (s * 1.5) / 72;
  if (d <= dotR - ring / 2) return WHITE;
  if (d <= dotR + ring / 2) return DOT_EDGE;
  let w = v <= 0 && Math.abs(u) <= -v ? 0 : u >= 0 && Math.abs(v) <= u ? 1 : v >= 0 && Math.abs(u) <= v ? 2 : 3;
  const base = WEDGES[(w + turns) % 4];
  // A soft bevel: lighter toward the top-left edge, darker toward the bottom-right.
  const edge = Math.min(h - Math.abs(u), h - Math.abs(v));
  const shade = edge < s * 0.05 ? (u + v < 0 ? 1.12 : 0.82) : 1;
  return base.map((c) => Math.min(255, Math.round(c * shade)));
}

/** Background at (x, y): birch with gentle wood-grain waves, and the dark tray behind the board. */
function background(x, y) {
  const trayPad = 14;
  const tx0 = bx - trayPad;
  const ty0 = by - trayPad;
  const tx1 = bx + 4 * side + 3 * gap + trayPad;
  const ty1 = by + 3 * side + 2 * gap + trayPad;
  if (x >= tx0 && x <= tx1 && y >= ty0 && y <= ty1) {
    const r = 18;
    const qx = Math.max(tx0 + r - x, x - (tx1 - r), 0);
    const qy = Math.max(ty0 + r - y, y - (ty1 - r), 0);
    if (qx * qx + qy * qy <= r * r) return TRAY;
  }
  const grain = Math.sin(y / 23 + Math.sin(x / 140) * 2.2) * 0.5 + 0.5;
  const k = grain > 0.985 ? 1 : 0;
  return k ? BIRCH_DARK : BIRCH;
}

/** A soft shadow under each tile, offset down-right. */
function shadow(x, y) {
  let s = 0;
  for (const t of tiles) {
    const c = tileColor([t[0] + 5, t[1] + 7, t[2], t[3], 0], x, y);
    if (c) s = Math.max(s, 0.22);
  }
  return s;
}

const S = 3; // samples per pixel side, for smooth edges
const px = Buffer.alloc(W * H * 4);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    let r = 0, g = 0, b = 0;
    for (let sy = 0; sy < S; sy++) {
      for (let sx = 0; sx < S; sx++) {
        const X = x + (sx + 0.5) / S;
        const Y = y + (sy + 0.5) / S;
        let c = null;
        for (let i = tiles.length - 1; i >= 0 && !c; i--) c = tileColor(tiles[i], X, Y);
        if (!c) {
          const bg = background(X, Y);
          const sh = sx === 1 && sy === 1 ? shadow(X, Y) : 0;
          c = bg.map((v) => v * (1 - sh));
        }
        r += c[0];
        g += c[1];
        b += c[2];
      }
    }
    const i = (y * W + x) * 4;
    px[i] = Math.round(r / (S * S));
    px[i + 1] = Math.round(g / (S * S));
    px[i + 2] = Math.round(b / (S * S));
    px[i + 3] = 255;
  }
}

function png(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(zlib.crc32(body) >>> 0);
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const outDir = path.join(__dirname, '..', 'store');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'feature-graphic.png'), png(W, H, px));
console.log('store/feature-graphic.png written');
