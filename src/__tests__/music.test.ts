import { describe, expect, test } from '@jest/globals';
import fs from 'fs';
import path from 'path';

const DIR = path.join(__dirname, '..', '..', 'assets', 'music');
const TRACKS = ['chill', 'focus', 'drive'];

// The music loops (tools/make-music.cjs): valid, quiet enough, seamless, small, and original.
describe('music files', () => {
  test.each(TRACKS.map((t) => [t]))('%s: a mono 22.05 kHz 16-bit WAV loop with headroom and no seam', (name) => {
    const b = fs.readFileSync(path.join(DIR, `${name}.wav`));
    expect(b.toString('ascii', 0, 4)).toBe('RIFF');
    expect(b.readUInt16LE(22)).toBe(1);
    expect(b.readUInt32LE(24)).toBe(22050);
    expect(b.readUInt16LE(34)).toBe(16);
    const n = (b.length - 44) / 2;
    const s = (i: number) => b.readInt16LE(44 + i * 2) / 32768;
    let peak = 0;
    let steps = 0;
    for (let i = 0; i < n; i++) {
      peak = Math.max(peak, Math.abs(s(i)));
      if (i) steps += Math.abs(s(i) - s(i - 1));
    }
    expect(peak).toBeLessThanOrEqual(0.75);
    expect(n / 22050).toBeGreaterThan(15); // long enough not to feel like a short repeat
    // The end flows into the start: the jump there is no bigger than the music's usual movement.
    expect(Math.abs(s(0) - s(n - 1))).toBeLessThan(Math.max(0.02, (steps / n) * 4));
    expect(b.length).toBeLessThan(1.5 * 1024 * 1024);
  });

  test('every music file is listed as original in LICENSES.md, and nothing else is in the folder', () => {
    const files = fs.readdirSync(DIR);
    expect(files.filter((f) => f !== 'LICENSES.md').sort()).toEqual(TRACKS.map((t) => `${t}.wav`).sort());
    const licenses = fs.readFileSync(path.join(DIR, 'LICENSES.md'), 'utf8');
    for (const t of TRACKS) expect(licenses).toContain(`| ${t}.wav |`);
  });
});
