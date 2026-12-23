// Makes the Twirly Tiles sound effects from scratch, with math: no recordings, no samples, no
// third-party audio. Because we generate them ourselves, we own them completely. The only
// exception is in RECORDED below: a public-domain recording that this script lists but doesn't make.
// docs/sounds-and-goals-plan.md, Part 3 has the copyright rules.
//
//   node tools/make-sounds.cjs
//
// writes assets/sounds/*.wav (mono, 44.1 kHz, 16-bit) and assets/sounds/LICENSES.md. The same script
// always produces the same files (the "noise" is a fixed pseudo-random sequence).
//
// Copyright safety: notes come from a plain major-pentatonic scale (C D E G A), the stingers are
// short ascending arpeggios in rhythms invented here. None of them is a known tune or a known
// game / system sound. If one ever reminds you of something, change it.
const fs = require('fs');
const path = require('path');

const SR = 44100;
const OUT = path.join(__dirname, '..', 'assets', 'sounds');

// ---- Building blocks ----

/** Fixed pseudo-random noise in -1..1 (same every run). */
function noise(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return (s / 4294967296) * 2 - 1;
  };
}

/** An empty sound `sec` seconds long. */
const blank = (sec) => new Float32Array(Math.ceil(sec * SR));

/** Adds a sine that starts at t0 seconds, rises quickly (attack) and fades exponentially (tau). */
function sine(b, t0, freq, amp, tau, attack = 0.002) {
  if (freq >= SR / 2 - 500) return; // would alias
  const start = Math.round(t0 * SR);
  for (let i = start; i < b.length; i++) {
    const t = (i - start) / SR;
    const env = (1 - Math.exp(-t / attack)) * Math.exp(-t / tau);
    if (env < 1e-4 && t > tau * 3) break;
    b[i] += amp * env * Math.sin(2 * Math.PI * freq * t);
  }
}

/** A burst of band-filtered noise: the "tok" of wood on wood. */
function click(b, t0, amp, tau, center, q, seed) {
  const rand = noise(seed);
  const w0 = (2 * Math.PI * center) / SR;
  const alpha = Math.sin(w0) / (2 * q);
  const [b0, b2, a0, a1, a2] = [alpha, -alpha, 1 + alpha, -2 * Math.cos(w0), 1 - alpha];
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  const start = Math.round(t0 * SR);
  for (let i = start; i < b.length; i++) {
    const t = (i - start) / SR;
    if (t > tau * 8) break;
    const x = rand();
    const y = (b0 * x + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    b[i] += amp * 2.5 * y * Math.exp(-t / tau);
  }
}

/** A wooden click: noise tok + a short ringing body. `pitch` 1 = normal. */
function woodClick(b, t0, pitch, amp = 1, seed = 11) {
  click(b, t0, 1.0 * amp, 0.004, 1800 * pitch, 1.8, seed);
  sine(b, t0, 520 * pitch, 0.6 * amp, 0.03, 0.0008);
  sine(b, t0, 1310 * pitch, 0.35 * amp, 0.012, 0.0008);
  sine(b, t0, 230 * pitch, 0.25 * amp, 0.05, 0.001);
}

/** A marimba note: a soft strike, the pitch, and two quickly fading overtones. */
function marimba(b, t0, freq, amp = 1, tau = 0.3, attack = 0.003) {
  // Soft mallet: a round fundamental, one gentle overtone, a whisper of strike. Nothing shrill.
  sine(b, t0, freq, 1.0 * amp, tau, attack);
  sine(b, t0, freq * 2, 0.12 * amp, tau * 0.3, attack);
  sine(b, t0, freq * 4, 0.1 * amp, tau * 0.12, attack);
  click(b, t0, 0.04 * amp, 0.002, 1500, 1.2, 7 + Math.round(freq));
}

/**
 * A tile turning: a soft wooden "tok" that starts at once (0 ms), then a tiny airy tail.
 * The tok must lead: phones already start a sound a little late, so nothing may sit before it
 * (an earlier version had a 70 ms swish first, and the tok came after the tile had stopped).
 * `pitch` shifts the whole sound (the six variants differ by a few percent), `body` the wood.
 */
function flip(b, pitch, seed, body = 1) {
  // The tok: a round low thump and a short bright knock, full strength within ~2 ms.
  sine(b, 0, 380 * pitch * body, 0.55, 0.028, 0.0006);
  sine(b, 0, 760 * pitch, 0.14, 0.011, 0.0006);
  click(b, 0, 0.22, 0.0028, 1150 * pitch, 1.2, seed + 5);
  // The tail: a whisper of air after the knock, falling in pitch as the tile settles.
  const rand = noise(seed);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  const tail = 0.06;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    if (t > tail) break;
    const env = Math.min(1, t / 0.004) * Math.exp(-t / 0.018);
    const center = (1500 - 700 * (t / tail)) * pitch;
    const w0 = (2 * Math.PI * center) / SR;
    const alpha = Math.sin(w0) / (2 * 1.4);
    const [b0, b2, a0, a1, a2] = [alpha, -alpha, 1 + alpha, -2 * Math.cos(w0), 1 - alpha];
    const x = rand();
    const y = (b0 * x + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    b[i] += 0.12 * y * env;
  }
}

/** A heartbeat: a low "lub" and a softer "dub" right after. Felt more than heard. */
function heartbeat(b, t0 = 0) {
  for (const [dt, amp] of [[0, 1], [0.15, 0.6]]) {
    sine(b, t0 + dt, 62, 1.0 * amp, 0.07, 0.004);
    sine(b, t0 + dt, 124, 0.45 * amp, 0.045, 0.003);
    click(b, t0 + dt, 0.12 * amp, 0.006, 260, 0.9, 61 + Math.round(dt * 100));
  }
}

/** A quiet whoosh: band-filtered air sweeping down, the pattern hiding away. */
function whoosh(b, seed = 71) {
  const rand = noise(seed);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  const len = b.length / SR;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    const u = t / len;
    const env = Math.min(1, t / 0.012) * Math.exp(-((u - 0.25) ** 2) / 0.05) * (1 - u);
    const center = 2600 - 1900 * u;
    const w0 = (2 * Math.PI * center) / SR;
    const alpha = Math.sin(w0) / (2 * 0.8);
    const [b0, b2, a0, a1, a2] = [alpha, -alpha, 1 + alpha, -2 * Math.cos(w0), 1 - alpha];
    const x = rand();
    const y = (b0 * x + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    b[i] += y * env;
  }
}

/** A small bell: four inharmonic partials that ring for a while. */
function bell(b, t0, freq, amp = 1, tau = 0.5) {
  [[1, 1, 1], [2.0, 0.5, 0.6], [2.76, 0.35, 0.4], [5.4, 0.15, 0.2]].forEach(([mult, a, t]) => sine(b, t0, freq * mult, a * amp, tau * t, 0.001));
}

/** One low, muffled wooden note that sinks a little as it fades: "not quite", never a buzzer. */
function sink(b, t0, freq, amp = 1) {
  const start = Math.round(t0 * SR);
  let phase = 0;
  for (let i = start; i < b.length; i++) {
    const t = (i - start) / SR;
    phase += (2 * Math.PI * freq * (1 - 0.16 * (1 - Math.exp(-t / 0.11)))) / SR;
    const env = 1 - Math.exp(-t / 0.002);
    // The octave above keeps it clear on phone speakers, which barely play the lowest notes.
    b[i] += amp * env * (Math.sin(phase) * Math.exp(-t / 0.15) + 0.45 * Math.sin(2 * phase) * Math.exp(-t / 0.09) + 0.1 * Math.sin(4 * phase) * Math.exp(-t / 0.025));
  }
  click(b, t0, 0.1 * amp, 0.003, 900, 1.1, 77);
}

// Plain major-pentatonic notes (Hz): C D E G A over two octaves.
const N = { C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880.0, C6: 1046.5, D6: 1174.66, E6: 1318.51, G6: 1567.98, A6: 1760.0, C7: 2093.0, D7: 2349.32, E7: 2637.02, G7: 3135.96 };
// 14 notes: Endless and League rounds climb them one by one (src/reveal.ts).
const SCALE = [N.C5, N.D5, N.E5, N.G5, N.A5, N.C6, N.D6, N.E6, N.G6, N.A6, N.C7, N.D7, N.E7, N.G7];

// ---- The sounds ----
// Each: [name, seconds, peak level 0-1, how it's built, what it's for]
const SOUNDS = [
  ...[[0.94, 1.0], [0.97, 1.04], [1.0, 0.97], [1.03, 1.02], [1.06, 0.96], [1.09, 1.03]].map(([pitch, body], i) => [
    `turn${i + 1}`, 0.12, 0.42, (b) => flip(b, pitch, 11 + i, body), `A tile turns (variant ${i + 1} of 6, a little ${pitch < 1 ? 'lower' : pitch > 1 ? 'higher' : 'in the middle'})`,
  ]),
  ...SCALE.map((f, i) => [`right${i}`, 0.42, i >= 10 ? 0.38 : 0.45, (b) => marimba(b, 0, f, 1, i >= 10 ? 0.2 : 0.25), `A cleared Endless or League round, note ${i + 1} of 14 up the scale`]),
  ['correct', 0.5, 0.5, (b) => marimba(b, 0, N.E5, 1, 0.35), 'Check: you earned at least one star'],
  ['incorrect', 0.6, 0.55, (b) => sink(b, 0, 415), 'Check: no stars, or an Endless run is over'],
  ['tap', 0.07, 0.32, (b) => { sine(b, 0, 620, 0.6, 0.015, 0.001); click(b, 0, 0.2, 0.002, 1400, 1.2, 31); }, 'A button tap'],
  ['heartbeat', 0.4, 0.55, (b) => heartbeat(b), 'Heartbeat in the last 3 seconds of looking (twice a second in League Runs)'],
  ['whoosh', 0.3, 0.38, (b) => whoosh(b), 'The pattern hides: time to rebuild'],
  ['tick', 0.08, 0.35, (b) => { sine(b, 0, 990, 0.6, 0.02, 0.001); sine(b, 0, 495, 0.25, 0.02, 0.001); }, 'Countdown tick (last seconds)'],
  ['shield', 1.0, 0.65, (b) => {
    woodClick(b, 0, 0.6, 0.3, 51);
    [N.C5, N.E5, N.G5].forEach((f, i) => marimba(b, i * 0.11, f, 0.9, 0.45, 0.006));
  }, 'A streak shield saves your streak'],
  ['streak', 1.3, 0.7, (b) => {
    [N.G5, N.A5, N.C6, N.E6, N.G6].forEach((f, i) => marimba(b, i * 0.08, f, 1, 0.3));
    marimba(b, 0.32, N.C6, 0.5, 0.6);
  }, 'A 7-day streak reward'],
  ['promote', 2.0, 0.75, (b) => {
    [N.C5, N.D5, N.E5, N.G5, N.A5, N.C6, N.D6, N.E6].forEach((f, i) => marimba(b, i * 0.07, f, 1, 0.3));
    [N.C6, N.E6, N.G6].forEach((f) => marimba(b, 0.56, f, 0.7, 0.7));
  }, 'Promoted in the League'],
  ['trophy', 2.2, 0.75, (b) => {
    [N.G5, N.C6, N.E6, N.G6].forEach((f, i) => marimba(b, i * 0.12, f, 1, 0.35));
    [N.C6, N.G6, N.C7].forEach((f) => marimba(b, 0.5, f, 0.6, 0.8));
    bell(b, 0.5, N.G6, 0.35, 0.7);
  }, 'A trophy'],
  ['gift', 1.3, 0.6, (b) => { bell(b, 0, N.A5, 1, 0.55); bell(b, 0.13, 1318.5, 0.8, 0.55); }, 'A gift or reward'],
];

/** Files that are not made here. Only CC0 / public domain: [name, what it's for, where it came from]. */
const RECORDED = [
  ['hooray', 'Three stars: a crowd cheers with the confetti', 'CC0: "hooray.wav" by Vesperia94, https://freesound.org/people/Vesperia94/sounds/403057/ (downloaded 2026-12-23, shortened and levelled)'],
];

// ---- Writing the files ----

function toWav(samples, peakTarget) {
  let peak = 0;
  for (const s of samples) peak = Math.max(peak, Math.abs(s));
  const gain = peak > 0 ? peakTarget / peak : 1;
  const fade = Math.round(0.006 * SR); // soft end so there's never a click
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((s, i) => {
    const out = s * gain * (i > samples.length - fade ? (samples.length - i) / fade : 1);
    data.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(out * 32767))), i * 2);
  });
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16); // fmt chunk size
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(SR, 24);
  header.writeUInt32LE(SR * 2, 28); // bytes per second
  header.writeUInt16LE(2, 32); // bytes per frame
  header.writeUInt16LE(16, 34); // bits
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

fs.mkdirSync(OUT, { recursive: true });
let total = 0;
const rows = [];
for (const [name, sec, peak, build, use] of SOUNDS) {
  const b = blank(sec);
  build(b);
  const wav = toWav(b, peak);
  fs.writeFileSync(path.join(OUT, `${name}.wav`), wav);
  total += wav.length;
  rows.push({ name, use, sec });
}

const lines = [
  '# Sound licenses',
  '',
  'Every file in this folder except `hooray.wav` is **original**: made from scratch by `tools/make-sounds.cjs` (sine waves, filtered',
  'noise and simple envelopes), with no recordings, samples or loops. `hooray.wav` is a public-domain (CC0)',
  'recording. So there is no license to follow and no attribution to show. Run `node tools/make-sounds.cjs` to',
  'rebuild the original ones exactly.',
  '',
  'If a sound from anywhere else is ever added, it must be CC0 or public domain, and it gets its own row below',
  'with the source, author, license and date (see docs/sounds-and-goals-plan.md, Part 3). A test fails if a',
  '`.wav` file has no row here.',
  '',
  '| File | Used for | Origin |',
  '|---|---|---|',
  ...rows.map((r) => `| ${r.name}.wav | ${r.use} | Original, made by tools/make-sounds.cjs |`),
  ...RECORDED.map(([name, use, origin]) => `| ${name}.wav | ${use} | ${origin} |`),
  '',
];
fs.writeFileSync(path.join(OUT, 'LICENSES.md'), lines.join('\n'));
console.log(`${rows.length} sounds, ${(total / 1024).toFixed(0)} KB in total -> assets/sounds/`);
