// Draws the app icons from the same picture as the website's logo (web/index.html): one painted
// tile, four colored wedges meeting at a white center dot. No image tools needed: the shapes are
// filled pixel by pixel (4×4 samples per pixel for smooth edges) and written as PNG with zlib.
//
//   node scripts/make-icons.cjs
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { Buffer } = require('buffer');

const RED = [0xe2, 0x40, 0x2f];
const BLUE = [0x23, 0x61, 0xd3];
const YELLOW = [0xf7, 0xbd, 0x22];
const GREEN = [0x3f, 0x9e, 0x46];
const BIRCH = [0xe6, 0xc0, 0x89];
const WHITE = [255, 255, 255];
const DOT_EDGE = [0xa8, 0xa8, 0xa8]; // the dot's thin outline (black at 25% on white)

/**
 * Color at (x, y) for a tile whose box is (x0, y0, side) with rounded corners `radius`
 * (0 = square; below 0 = the colors run on past the box to the picture's edges, keeping the dot
 * sized for the box). Returns [r, g, b, a] or null outside. `mono`: one white shape with gaps.
 */
function tileAt(x, y, x0, y0, side, radius, mono) {
  const u = x - x0;
  const v = y - y0;
  if (radius >= 0 && (u < 0 || v < 0 || u > side || v > side)) return null;
  if (radius > 0) {
    const cx = Math.min(Math.max(u, radius), side - radius);
    const cy = Math.min(Math.max(v, radius), side - radius);
    if ((u - cx) ** 2 + (v - cy) ** 2 > radius ** 2) return null;
  }
  const c = side / 2;
  const du = u - c;
  const dv = v - c;
  const d = Math.hypot(du, dv);
  const dotR = (side * 7) / 72;
  const ring = (side * 1.5) / 72;
  if (mono) {
    // Silhouette: the wedges with thin gaps along the diagonals, and a hole around the dot.
    const gap = side * 0.022;
    if (Math.abs(du - dv) / Math.SQRT2 < gap || Math.abs(du + dv) / Math.SQRT2 < gap) return null;
    if (d < dotR + gap && d > dotR) return null;
    return [...WHITE, 255];
  }
  if (d <= dotR - ring / 2) return [...WHITE, 255];
  if (d <= dotR + ring / 2) return [...DOT_EDGE, 255];
  // Wedges, as on the website: top red, right blue, bottom yellow, left green.
  if (dv <= 0 && Math.abs(du) <= -dv) return [...RED, 255];
  if (du >= 0 && Math.abs(dv) <= du) return [...BLUE, 255];
  if (dv >= 0 && Math.abs(du) <= dv) return [...YELLOW, 255];
  return [...GREEN, 255];
}

/** Inside a rounded square of the given inset and corner radius? */
function inRounded(x, y, size, inset, radius) {
  const lo = inset + radius;
  const hi = size - inset - radius;
  const cx = Math.min(Math.max(x, lo), hi);
  const cy = Math.min(Math.max(y, lo), hi);
  return x >= inset && y >= inset && x <= size - inset && y <= size - inset && (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2;
}

/**
 * frame: a rounded birch-wood square ({ inset, radius }) the tile sits in, like the wooden
 * edge of the icon on the website.
 */
function render(size, { bg = null, inset = 0, radius = 0, mono = false, tile = true, frame = null }) {
  const S = 4;
  const px = Buffer.alloc(size * size * 4);
  const side = size - 2 * inset;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < S; sy++) {
        for (let sx = 0; sx < S; sx++) {
          let c = tile ? tileAt(x + (sx + 0.5) / S, y + (sy + 0.5) / S, inset, inset, side, radius, mono) : null;
          if (!c && frame && inRounded(x + (sx + 0.5) / S, y + (sy + 0.5) / S, size, frame.inset, frame.radius)) c = [...BIRCH, 255];
          if (!c && bg) c = [...bg, 255];
          if (c) {
            r += c[0];
            g += c[1];
            b += c[2];
            a += c[3];
          }
        }
      }
      const n = S * S;
      const i = (y * size + x) * 4;
      // Average the samples' colors over the covered ones (premultiplied), so edges don't darken.
      const cover = a / 255;
      px[i] = cover ? Math.round(r / cover) : 0;
      px[i + 1] = cover ? Math.round(g / cover) : 0;
      px[i + 2] = cover ? Math.round(b / cover) : 0;
      px[i + 3] = Math.round(a / n);
    }
  }
  return png(size, size, px);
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
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const out = (name, buf) => fs.writeFileSync(path.join(__dirname, '..', 'assets', name), buf);

// The app icon is the website's logo (web/index.html): the painted tile filling a rounded square,
// white dot in the middle, no frame.
// Store icon: the full square; the stores round the corners themselves.
out('icon.png', render(1024, {}));
// Android adaptive icon: the launcher shows only the middle 2/3 of this picture (the box below) and
// rounds its corners. The colors run on to the edges, so nothing else ever shows around them.
out('android-icon-foreground.png', render(1024, { inset: 171, radius: -1 }));
out('android-icon-background.png', render(1024, { bg: BIRCH, tile: false }));
out('android-icon-monochrome.png', render(1024, { inset: 171, radius: -1, mono: true }));
// Splash and web favicon: the rounded tile, as on the website (corner radius 16 of 72).
out('splash-icon.png', render(1024, { inset: 160, radius: 160 }));
out('favicon.png', render(48, { radius: 10 }));
// Google Play store listing icon: 512 x 512, full square (Play rounds the corners itself).
fs.writeFileSync(path.join(__dirname, '..', 'store', 'play-icon-512.png'), render(512, {}));
console.log('icons written');
