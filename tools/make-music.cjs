// Makes the two background music loops from scratch, with math: no recordings, samples or
// third-party audio, so we own them completely (like tools/make-sounds.cjs for the effects).
//
//   node tools/make-music.cjs
//
// writes assets/music/*.wav (mono, 22.05 kHz, 16-bit) and assets/music/LICENSES.md.
//
// - chill.wav: home and menus. Slow (70 beats a minute), soft pad, a few electric-piano
//   notes and a round bass. No drums, nothing sharp: it should sit behind the game, not pull focus.
// - focus.wav: puzzles. 104 bpm in A minor: a ticking arpeggio and pulsing bass, light drums.
// - drive.wav: Endless runs. 118 bpm in D minor: four-on-the-floor drums, galloping bass.
//   Both push you on, while staying low under the game sounds.
//
// Both loop seamlessly: each is rendered with a tail, and the tail (pad release, reverb) is folded
// back onto the start, so the end flows straight into the beginning.
//
// Copyright safety: the chords are plain seventh chords that every song uses (no melody or riff
// from anything known); the note patterns and drum grooves were written here.
const fs = require('fs');
const path = require('path');
const { Buffer } = require('buffer');

const SR = 22050;
const OUT = path.join(__dirname, '..', 'assets', 'music');

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

/** Fixed pseudo-random numbers in -1..1 (same every run). */
function noise(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return (s / 4294967296) * 2 - 1;
  };
}

/** A sine with an attack, an optional hold, then an exponential fade (tau seconds). */
function tone(b, t0, freq, amp, { attack = 0.005, hold = 0, tau = 0.5, vibrato = 0 } = {}) {
  if (freq >= SR / 2 - 300) return;
  const start = Math.round(t0 * SR);
  let phase = 0;
  for (let i = start; i < b.length; i++) {
    const t = (i - start) / SR;
    const rise = t < attack ? t / attack : 1;
    const fall = t < attack + hold ? 1 : Math.exp(-(t - attack - hold) / tau);
    const env = rise * fall;
    if (t > attack + hold && env < 1e-4) break;
    const f = vibrato ? freq * (1 + vibrato * Math.sin(2 * Math.PI * 4.5 * t)) : freq;
    phase += (2 * Math.PI * f) / SR;
    b[i] += amp * env * Math.sin(phase);
  }
}

/** Band-filtered noise burst (drums). */
function hiss(b, t0, amp, tau, center, q, seed, attack = 0.001) {
  const rand = noise(seed);
  const w0 = (2 * Math.PI * Math.min(center, SR * 0.45)) / SR;
  const alpha = Math.sin(w0) / (2 * q);
  const [b0, b2, a0, a1, a2] = [alpha, -alpha, 1 + alpha, -2 * Math.cos(w0), 1 - alpha];
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  const start = Math.round(t0 * SR);
  for (let i = start; i < b.length; i++) {
    const t = (i - start) / SR;
    if (t > attack + tau * 7) break;
    const x = rand();
    const y = (b0 * x + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    const env = (t < attack ? t / attack : 1) * Math.exp(-Math.max(0, t - attack) / tau);
    b[i] += amp * 2 * y * env;
  }
}

// ---- Instruments ----

/** Soft pad: two slightly detuned sines and a quiet octave, slow in and slow out. */
function pad(b, t0, midi, len, amp) {
  const f = hz(midi);
  const opts = { attack: 1.1, hold: Math.max(0, len - 1.1), tau: 0.9 };
  tone(b, t0, f * 0.9985, amp * 0.5, opts);
  tone(b, t0, f * 1.0015, amp * 0.5, opts);
  tone(b, t0, f * 2, amp * 0.12, opts);
}

/** Electric piano: a round fundamental, a quicker second harmonic and a faint bell on top. */
function keys(b, t0, midi, amp) {
  const f = hz(midi);
  tone(b, t0, f, amp, { attack: 0.006, tau: 0.9 });
  tone(b, t0, f * 2, amp * 0.22, { attack: 0.004, tau: 0.35 });
  tone(b, t0, f * 7, amp * 0.03, { attack: 0.002, tau: 0.06 });
}

/** Bass: the root plus harmonics, so phone speakers (which can't play deep notes) still carry it. */
function bass(b, t0, midi, len, amp) {
  const f = hz(midi);
  const opts = { attack: 0.012, hold: len * 0.6, tau: len * 0.5 };
  tone(b, t0, f, amp, opts);
  tone(b, t0, f * 2, amp * 0.45, opts);
  tone(b, t0, f * 3, amp * 0.15, { ...opts, tau: len * 0.3 });
}

/** Soft kick: a quick drop in pitch with a body high enough for small speakers. */
function kick(b, t0, amp) {
  const start = Math.round(t0 * SR);
  let phase = 0;
  for (let i = start; i < b.length; i++) {
    const t = (i - start) / SR;
    if (t > 0.45) break;
    const f = 52 + 95 * Math.exp(-t / 0.035);
    phase += (2 * Math.PI * f) / SR;
    const env = Math.min(1, t / 0.002) * Math.exp(-t / 0.16);
    b[i] += amp * env * (Math.sin(phase) + 0.25 * Math.sin(2 * phase));
  }
  hiss(b, t0, amp * 0.08, 0.004, 2500, 1, 5);
}

/** Brushed snare: a soft swish of noise and a little tone, never a crack. */
function snare(b, t0, amp, seed) {
  hiss(b, t0, amp * 0.55, 0.075, 2400, 0.7, seed, 0.006);
  tone(b, t0, 196, amp * 0.25, { attack: 0.002, tau: 0.045 });
}

/** Closed hat: a tiny high tick. */
function hat(b, t0, amp, seed) {
  hiss(b, t0, amp, 0.018, 8200, 1.2, seed, 0.0008);
}

// ---- Reverb (a small Freeverb-style room) ----

function reverb(dry, wet, roomSize = 0.82, damp = 0.35) {
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617].map((d) => ({ buf: new Float32Array(Math.round((d * SR) / 44100)), i: 0, store: 0 }));
  const alls = [556, 441, 341, 225].map((d) => ({ buf: new Float32Array(Math.round((d * SR) / 44100)), i: 0 }));
  const out = new Float32Array(dry.length);
  for (let n = 0; n < dry.length; n++) {
    const x = dry[n] * 0.015;
    let y = 0;
    for (const c of combs) {
      const o = c.buf[c.i];
      c.store = o * (1 - damp) + c.store * damp;
      c.buf[c.i] = x + c.store * roomSize;
      c.i = (c.i + 1) % c.buf.length;
      y += o;
    }
    for (const a of alls) {
      const o = a.buf[a.i];
      a.buf[a.i] = y + o * 0.5;
      a.i = (a.i + 1) % a.buf.length;
      y = o - y;
    }
    out[n] = dry[n] + y * wet;
  }
  return out;
}

// ---- The two loops ----

// Chords as [bass note, pad notes]. Plain seventh chords.
const FMAJ7 = [41, [53, 57, 60, 64]];
const EM7 = [40, [52, 55, 59, 62]];
const DM7 = [38, [50, 53, 57, 60]];
const CMAJ7 = [36, [48, 52, 55, 59]];
const AM7 = [45, [57, 60, 64, 67]];
const G6 = [43, [55, 59, 62, 64]];

/** chill: 8 bars at 70 bpm, each chord 2 bars. */
function chill() {
  const beat = 60 / 70;
  const chordLen = beat * 8;
  const loop = chordLen * 4;
  const b = new Float32Array(Math.ceil((loop + 6) * SR));
  // Electric piano: a few notes per chord, [beat, chord tone (0-3), octave up?]. Two shapes so
  // neighbors differ; long gaps on purpose.
  const shapes = [
    [[0, 3, 12], [1.5, 2, 12], [3, 1, 12], [5, 2, 12], [6.5, 0, 24]],
    [[0.5, 1, 12], [2, 3, 12], [3.5, 2, 12], [5.5, 3, 12]],
  ];
  [FMAJ7, EM7, DM7, CMAJ7].forEach(([root, notes], c) => {
    const t = c * chordLen;
    notes.forEach((m) => pad(b, t, m, chordLen, 0.085));
    bass(b, t, root + 12, beat * 2.6, 0.14);
    bass(b, t + beat * 3.5, root + 12, beat * 0.9, 0.08);
    bass(b, t + beat * 4, root + 12, beat * 2.6, 0.12);
    shapes[c % 2].forEach(([at, tone_, up]) => keys(b, t + at * beat, notes[tone_] + up, 0.09));
  });
  return { b: reverb(b, 0.32), loop };
}

/** A soft plucked note (like a kalimba): quick, round, gone in a moment. */
function pluck(b, t0, midi, amp) {
  const f = hz(midi);
  tone(b, t0, f, amp, { attack: 0.003, tau: 0.45 });
  tone(b, t0, f * 2, amp * 0.18, { attack: 0.002, tau: 0.12 });
  tone(b, t0, f * 3, amp * 0.05, { attack: 0.002, tau: 0.04 });
}

// Minor triads for the game tracks: [bass note, chord tones].
const AMIN = [45, [57, 60, 64]];
const FMAJ = [41, [53, 57, 60]];
const CMAJ = [36, [55, 60, 64]];
const GMAJ = [43, [55, 59, 62]];
const DMIN = [38, [50, 53, 57]];
const BBMAJ = [34, [58, 62, 65]];

/**
 * focus: for puzzles. 104 bpm, A minor, one chord a bar (Am F C G, twice). A plucked 16th-note
 * arpeggio and a pulsing eighth-note bass give a "clock is ticking" drive; light kick and hats
 * keep time, and a soft snare joins in the second half so the loop builds.
 */
function focus() {
  const beat = 60 / 104;
  const step = beat / 4;
  const bar = beat * 4;
  const loop = bar * 8;
  const dry = new Float32Array(Math.ceil((loop + 5) * SR));
  const drums = new Float32Array(dry.length);
  // Chord tones for each 16th (3 = the root an octave up).
  const arp = [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1, 2, 3, 2, 1];
  [AMIN, FMAJ, CMAJ, GMAJ, AMIN, FMAJ, CMAJ, GMAJ].forEach(([root, notes], bi) => {
    const t = bi * bar;
    notes.forEach((m) => pad(dry, t, m, bar, 0.035));
    // Bass: eighths, every other one an octave up.
    for (let e = 0; e < 8; e++) bass(dry, t + e * 2 * step, root + (e % 2 ? 24 : 12), step * 1.6, e % 2 ? 0.07 : 0.11);
    arp.forEach((k, s) => pluck(dry, t + s * step, (k === 3 ? notes[0] + 12 : notes[k]) + 12, s % 4 === 0 ? 0.06 : 0.035));
    [0, 8].forEach((s) => kick(drums, t + s * step, 0.36));
    [2, 6, 10, 14].forEach((s) => hat(drums, t + s * step, 0.07, 900 + bi * 16 + s));
    if (bi >= 4) [4, 12].forEach((s) => snare(drums, t + s * step, 0.2, 500 + bi * 2 + s));
  });
  const mixed = reverb(dry, 0.22);
  const room = reverb(drums, 0.06, 0.6, 0.5);
  for (let i = 0; i < mixed.length; i++) mixed[i] += room[i];
  return { b: mixed, loop };
}

/**
 * drive: Endless runs. 118 bpm, D minor (Dm Bb F C, twice). Four-on-the-floor kick, snare on 2 and
 * 4, 16th hats, a galloping bass and a plucked arpeggio, with a snare fill into the loop's start.
 */
function drive() {
  const beat = 60 / 118;
  const step = beat / 4;
  const bar = beat * 4;
  const loop = bar * 8;
  const dry = new Float32Array(Math.ceil((loop + 5) * SR));
  const drums = new Float32Array(dry.length);
  const gallop = [0, 2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15];
  const arp = [0, 2, 1, 2, 0, 2, 1, 2, 0, 2, 1, 2, 0, 1, 2, 1];
  [DMIN, BBMAJ, FMAJ, CMAJ, DMIN, BBMAJ, FMAJ, CMAJ].forEach(([root, notes], bi) => {
    const t = bi * bar;
    notes.forEach((m) => pad(dry, t, m, bar, 0.03));
    gallop.forEach((s) => bass(dry, t + s * step, root + (s === 4 || s === 12 ? 24 : 12), step * 0.9, s % 4 === 0 ? 0.11 : 0.07));
    arp.forEach((k, s) => pluck(dry, t + s * step, notes[k] + 12, s % 4 === 0 ? 0.045 : 0.028));
    [0, 4, 8, 12].forEach((s) => kick(drums, t + s * step, 0.45));
    const fill = bi === 7;
    [4, 12].forEach((s) => snare(drums, t + s * step, 0.32, 300 + bi * 2 + s));
    if (fill) [13, 14, 15].forEach((s, k) => snare(drums, t + s * step, 0.14 + 0.06 * k, 400 + s));
    for (let s = 0; s < 16; s++) hat(drums, t + s * step, s % 4 === 2 ? 0.1 : s % 2 === 0 ? 0.05 : 0.035, 700 + bi * 16 + s);
  });
  const mixed = reverb(dry, 0.2);
  const room = reverb(drums, 0.06, 0.6, 0.5);
  for (let i = 0; i < mixed.length; i++) mixed[i] += room[i];
  return { b: mixed, loop };
}

// ---- Writing the files ----

/** Folds the tail onto the start (seamless loop), sets the level and writes a 16-bit mono WAV. */
function toLoopWav(b, loopSec, peakTarget) {
  const n = Math.round(loopSec * SR);
  const out = new Float32Array(n);
  for (let i = 0; i < b.length; i++) out[i % n] += b[i];
  let peak = 0;
  for (const s of out) peak = Math.max(peak, Math.abs(s));
  const gain = peakTarget / peak;
  const data = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) data.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(out[i] * gain * 32767))), i * 2);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write('WAVEfmt ', 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(SR, 24);
  h.writeUInt32LE(SR * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

const TRACKS = [
  ['chill', chill, 'Background music: home and menus'],
  ['focus', focus, 'Background music: puzzles'],
  ['drive', drive, 'Background music: Endless runs (with drums)'],
];

fs.mkdirSync(OUT, { recursive: true });
const rows = [];
for (const [name, make, use] of TRACKS) {
  const { b, loop } = make();
  const wav = toLoopWav(b, loop, 0.7);
  fs.writeFileSync(path.join(OUT, `${name}.wav`), wav);
  rows.push(`| ${name}.wav | ${use} | Original, made by tools/make-music.cjs |`);
  console.log(`${name}: ${loop.toFixed(1)} s loop, ${(wav.length / 1024).toFixed(0)} KB`);
}
fs.writeFileSync(
  path.join(OUT, 'LICENSES.md'),
  [
    '# Music licenses',
    '',
    'Every file in this folder is **original**: made from scratch by `tools/make-music.cjs` (sine waves, filtered',
    'noise, simple envelopes and a small reverb). No recordings, samples, loops or third-party audio were used,',
    'so there is no license to follow and no attribution to show. Run `node tools/make-music.cjs` to rebuild them.',
    '',
    '| File | Used for | Origin |',
    '|---|---|---|',
    ...rows,
    '',
  ].join('\n'),
);
