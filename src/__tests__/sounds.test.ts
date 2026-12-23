import { describe, expect, jest, test } from '@jest/globals';
import fs from 'fs';
import path from 'path';
import { CHECK_MS, climbNotes, MAX_LIFT, resultSounds, revealDelay, revealEndMs, revealStep, rightNote, waveLift, waveSounds } from '../reveal';
import { NOTE_COUNT, SOUND_NAMES, TURN_VARIANTS } from '../soundNames';

const DIR = path.join(__dirname, '..', '..', 'assets', 'sounds');

// ---------------------------------------------------------------------------
// The sound files: all there, valid, not too loud, and every one recorded as original.
// ---------------------------------------------------------------------------
describe('sound files', () => {
  const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.wav'));

  test('exactly the sounds in the list exist, no more and no fewer', () => {
    expect(files.map((f) => f.replace('.wav', '')).sort()).toEqual([...SOUND_NAMES].sort());
  });

  test.each(SOUND_NAMES.map((n) => [n] as const))('%s: a valid mono 44.1 kHz 16-bit WAV, audible, never clipping, under 2.5 s', (name) => {
    const b = fs.readFileSync(path.join(DIR, `${name}.wav`));
    expect(b.toString('ascii', 0, 4)).toBe('RIFF');
    expect(b.toString('ascii', 8, 12)).toBe('WAVE');
    expect(b.readUInt16LE(20)).toBe(1); // PCM
    expect(b.readUInt16LE(22)).toBe(1); // mono
    expect(b.readUInt32LE(24)).toBe(44100);
    expect(b.readUInt16LE(34)).toBe(16);
    expect(b.readUInt32LE(40)).toBe(b.length - 44); // the size in the header is right
    const samples = (b.length - 44) / 2;
    expect(samples / 44100).toBeLessThanOrEqual(2.5);
    let peak = 0;
    let sum = 0;
    for (let i = 44; i < b.length; i += 2) {
      const v = Math.abs(b.readInt16LE(i)) / 32768;
      peak = Math.max(peak, v);
      sum += v * v;
    }
    expect(peak).toBeLessThanOrEqual(0.8); // headroom: never clips, even with other audio mixing in
    expect(peak).toBeGreaterThanOrEqual(0.3); // and it isn't (nearly) silent
    expect(Math.sqrt(sum / samples)).toBeGreaterThan(0.02);
    expect(Math.abs(b.readInt16LE(b.length - 2))).toBeLessThan(40); // ends at silence, so no click
  });

  // Phones already start a sound a little late, so the quick sounds may not add any delay of their
  // own: they reach half their loudness within 5 ms. (The tile turns once had a 70 ms swish before
  // their "tok", and it was heard after the tile had stopped.)
  const QUICK = SOUND_NAMES.filter((n) => /^(turn\d|right\d+|tap|check|tick|wrong|heartbeat)$/.test(n));
  test.each(QUICK.map((n) => [n] as const))('%s starts at once (half its peak within 5 ms)', (name) => {
    const b = fs.readFileSync(path.join(DIR, `${name}.wav`));
    const n = (b.length - 44) / 2;
    let peak = 0;
    for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(b.readInt16LE(44 + i * 2)));
    let first = n;
    for (let i = 0; i < n; i++) if (Math.abs(b.readInt16LE(44 + i * 2)) >= peak / 2) { first = i; break; }
    expect((first / 44100) * 1000).toBeLessThanOrEqual(5);
  });

  test('six tile-turn variants and fourteen notes, all different from each other', () => {
    expect(SOUND_NAMES.filter((n) => /^turn\d$/.test(n))).toHaveLength(TURN_VARIANTS);
    expect(SOUND_NAMES.filter((n) => /^right\d+$/.test(n))).toHaveLength(NOTE_COUNT);
    const bodies = SOUND_NAMES.filter((n) => /^turn\d$/.test(n)).map((n) => fs.readFileSync(path.join(DIR, `${n}.wav`)).toString('base64'));
    expect(new Set(bodies).size).toBe(TURN_VARIANTS);
  });

  test('the whole set is small (under 2 MB)', () => {
    const total = files.reduce((s, f) => s + fs.statSync(path.join(DIR, f)).size, 0);
    expect(total).toBeLessThan(2 * 1024 * 1024);
  });

  test('every sound file has a row in LICENSES.md saying where it came from', () => {
    const licenses = fs.readFileSync(path.join(DIR, 'LICENSES.md'), 'utf8');
    for (const f of files) {
      const row = licenses.split('\n').find((l) => l.startsWith(`| ${f} |`));
      expect(row).toBeDefined();
      // Either original (made by our script), or a CC0 / public-domain entry with a source link.
      expect(row!).toMatch(/Original, made by tools\/make-sounds\.cjs|CC0|Public domain/);
    }
  });

  test('no audio files other than the ones we made are hiding in the folder', () => {
    const others = fs.readdirSync(DIR).filter((f) => !f.endsWith('.wav') && f !== 'LICENSES.md');
    expect(others).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Timing of the check wave and the sounds after it
// ---------------------------------------------------------------------------
describe('check wave timing', () => {
  test('a wave takes about a second whatever the board size', () => {
    for (const count of [4, 9, 16, 25]) {
      const last = revealDelay(count - 1, count) - revealDelay(0, count);
      expect(last).toBeLessThanOrEqual(1110);
      expect(last).toBeGreaterThanOrEqual(count === 4 ? 200 : 700);
    }
    expect(revealStep(9)).toBe(90); // slow enough to hear each note on small boards
    expect(revealStep(25)).toBeCloseTo(44, 0); // faster on big ones
  });

  test('the end of the wave is the last tile start plus its own animation', () => {
    expect(revealEndMs(9)).toBe(revealDelay(8, 9) + CHECK_MS);
    expect(revealEndMs(0)).toBe(0);
  });

  test('right tiles climb the whole scale, from note 0 to note 9', () => {
    expect(rightNote(0, 9)).toBe(0);
    expect(rightNote(8, 9)).toBe(9);
    expect(rightNote(0, 25)).toBe(0);
    expect(rightNote(24, 25)).toBe(9);
    const run = Array.from({ length: 9 }, (_, i) => rightNote(i, 9));
    expect([...run].sort((a, b) => a - b)).toEqual(run); // never goes down
    expect(rightNote(0, 1)).toBe(4); // a single right tile gets a middle note
  });

  test('a perfect 3x3 plays a rising run of 9 notes, one per tile, in time with the hops', () => {
    const results = Array(9).fill(true);
    const w = waveSounds(results, [...Array(9).keys()]);
    expect(w).toHaveLength(9);
    // nine tiles spread over ten notes: 0, 1, 2, 3(4), 5, 6, 7, 8, 9 (each step is 9/8 of a note)
    expect(w.map((x) => x.name)).toEqual(Array.from({ length: 9 }, (_, i) => `right${Math.round((i * 9) / 8)}`));
    expect(w[0].name).toBe('right0');
    expect(w[8].name).toBe('right9');
    expect(w.map((x) => x.at)).toEqual(Array.from({ length: 9 }, (_, i) => revealDelay(i, 9)));
  });

  test('wrong tiles are silent, and only right tiles count toward the climb', () => {
    const results = [true, false, true, true, false, true, true, true, true];
    const w = waveSounds(results, [...Array(9).keys()]);
    expect(w.map((x) => x.tile)).toEqual([0, 2, 3, 5, 6, 7, 8]); // no sound for tiles 1 and 4
    expect(w.map((x) => x.at)).toEqual([0, 2, 3, 5, 6, 7, 8].map((i) => revealDelay(i, 9))); // still in time with the hops
    const notes = w.map((x) => Number(x.name.replace('right', '')));
    expect(notes[0]).toBe(0);
    expect(notes[notes.length - 1]).toBe(9);
  });

  test('only the tiles in play are heard (Echo)', () => {
    const w = waveSounds([true, true, false, true], [0, 2]);
    expect(w.map((x) => x.tile)).toEqual([0]);
    expect(w.map((x) => x.name)).toEqual(['right4']); // a lone right tile gets a middle note
  });
});

describe('the climb', () => {
  test('good rounds in a row start the wave higher, one note each, up to the top', () => {
    expect([0, 1, 2, 3, 4, 5, 9].map(waveLift)).toEqual([0, 1, 2, 3, 4, 4, 4]);
    expect(waveLift(-2)).toBe(0);
    expect(MAX_LIFT + 10).toBe(NOTE_COUNT); // the highest wave still fits the 14 notes
  });

  test('a lifted wave climbs ten notes from higher up, and every note exists', () => {
    const all = [...Array(9).keys()];
    for (let lift = 0; lift <= 6; lift++) {
      const notes = waveSounds(Array(9).fill(true), all, lift).map((w) => Number(w.name.replace('right', '')));
      const up = Math.min(lift, MAX_LIFT);
      expect(notes[0]).toBe(up);
      expect(notes[8]).toBe(9 + up);
      for (const n of notes) expect(SOUND_NAMES).toContain(`right${n}`);
    }
  });

  test('wrong tiles are silent in a lifted wave too', () => {
    const w = waveSounds([true, false, true], [0, 1, 2], 3);
    expect(w.map((x) => x.name)).toEqual(['right3', 'right12']);
  });

  test('Endless rounds climb two notes at a time, a step per round, and stop at the top', () => {
    expect(climbNotes(1).map((n) => n.name)).toEqual(['right0', 'right2']);
    expect(climbNotes(2).map((n) => n.name)).toEqual(['right1', 'right3']);
    expect(climbNotes(12).map((n) => n.name)).toEqual(['right11', 'right13']);
    expect(climbNotes(40).map((n) => n.name)).toEqual(['right11', 'right13']);
    expect(climbNotes(1).map((n) => n.after)).toEqual([0, 110]);
    for (let r = 1; r <= 20; r++) for (const n of climbNotes(r)) expect(SOUND_NAMES).toContain(n.name);
  });
});

describe('sounds after the wave', () => {
  test('a perfect board gets the flourish', () => {
    expect(resultSounds(9, 9, 3)).toEqual([{ name: 'perfect', after: 0 }]);
    expect(resultSounds(25, 25, 2)).toEqual([{ name: 'perfect', after: 0 }]);
  });
  test('one tile away gets a soft sigh', () => {
    expect(resultSounds(8, 9, 1)).toEqual([{ name: 'nearMiss', after: 0 }]);
  });
  test('otherwise one note per star, rising', () => {
    expect(resultSounds(7, 9, 1).map((s) => s.name)).toEqual(['star1']);
    expect(resultSounds(7, 9, 2).map((s) => s.name)).toEqual(['star1', 'star2']);
    expect(resultSounds(7, 9, 2).map((s) => s.after)).toEqual([0, 220]);
  });
  test('no stars means silence', () => {
    expect(resultSounds(3, 9, 0)).toEqual([]);
  });
  test('nothing for an empty board', () => {
    expect(resultSounds(0, 0, 0)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// The player, with the audio library replaced by a stand-in
// ---------------------------------------------------------------------------
type MockPlayer = {
  source: unknown;
  options: unknown;
  volume: number;
  seekTo: jest.Mock;
  play: jest.Mock;
  pause: jest.Mock;
  /** Pretend the sound reached its end (the library's "didJustFinish" status). */
  finish: () => void;
};
const mockCreated: MockPlayer[] = [];
const mockSetMode = jest.fn((..._args: unknown[]) => Promise.resolve());
jest.mock('expo-audio', () => ({
  createAudioPlayer: (source: unknown, options: unknown) => {
    let listener: (s: { didJustFinish: boolean }) => void = () => {};
    const p: MockPlayer = {
      source,
      options,
      volume: 1,
      seekTo: jest.fn(() => Promise.resolve()),
      play: jest.fn(),
      pause: jest.fn(),
      finish: () => listener({ didJustFinish: true }),
    };
    Object.assign(p, { addListener: (_: string, fn: typeof listener) => (listener = fn) });
    mockCreated.push(p);
    return p;
  },
  setAudioModeAsync: (...a: unknown[]) => mockSetMode(...a),
}));
const settle = () => new Promise((r) => setTimeout(r, 0));

describe('the sound player', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const load = () => require('../sound') as typeof import('../sound');
  const fresh = () => {
    mockCreated.length = 0;
    mockSetMode.mockClear();
    const s = load();
    s.resetSoundsForTests();
    s.SOUND.enabled = true;
    s.SOUND.onSilent = false;
    return s;
  };

  test('a ready player starts at once, with no rewind first (rewinding before playing made the phone wait)', () => {
    const s = fresh();
    s.playSound('gift');
    expect(mockCreated).toHaveLength(1);
    expect(mockCreated[0].play).toHaveBeenCalledTimes(1);
    expect(mockCreated[0].seekTo).not.toHaveBeenCalled();
  });

  test('players keep the audio session on and load the whole file first', () => {
    const s = fresh();
    s.playSound('gift');
    expect(mockCreated[0].options).toMatchObject({ keepAudioSessionActive: true, downloadFirst: true });
  });

  test('when a sound finishes it is rewound right away and is ready again', async () => {
    const s = fresh();
    s.playSound('gift');
    mockCreated[0].finish();
    expect(mockCreated[0].seekTo).toHaveBeenCalledWith(0);
    await settle();
    s.playSound('gift');
    expect(mockCreated[0].play).toHaveBeenCalledTimes(2);
    expect(mockCreated[0].seekTo).toHaveBeenCalledTimes(1); // only the rewind after finishing
  });

  test('makes players once and reuses them', () => {
    const s = fresh();
    s.playSound('check');
    s.playSound('check');
    s.playSound('check');
    expect(mockCreated).toHaveLength(2); // check has two players
    expect(mockCreated[0].play.mock.calls.length + mockCreated[1].play.mock.calls.length).toBe(3);
  });

  test('fast taps use a fresh player each time; only when all are busy is one restarted', () => {
    const s = fresh();
    s.playSound('turn1');
    s.playSound('turn1');
    expect(mockCreated).toHaveLength(2); // each of the 6 tile sounds has two players
    expect(mockCreated.map((p) => p.play.mock.calls.length)).toEqual([1, 1]);
    expect(mockCreated.every((p) => p.seekTo.mock.calls.length === 0)).toBe(true);
    s.playSound('turn1'); // both still playing: the oldest restarts
    expect(mockCreated[0].seekTo).toHaveBeenCalledWith(0);
    expect(mockCreated[0].play).toHaveBeenCalledTimes(2);
  });

  test('does nothing when sounds are off', () => {
    const s = fresh();
    s.SOUND.enabled = false;
    s.playSound('perfect');
    expect(mockCreated).toHaveLength(0);
  });

  test('volume stays between 0 and 1', async () => {
    const s = fresh();
    s.playSound('gift', 5);
    expect(mockCreated[0].volume).toBe(1);
    mockCreated[0].finish();
    await settle();
    s.playSound('gift', -1);
    expect(mockCreated[0].volume).toBe(0);
    mockCreated[0].finish();
    await settle();
    s.playSound('gift', 0.4);
    expect(mockCreated[0].volume).toBe(0.4);
  });

  test('an audio error never reaches the game', () => {
    const s = fresh();
    s.playSound('gift');
    mockCreated[0].play.mockImplementation(() => {
      throw new Error('audio device gone');
    });
    expect(() => s.playSound('gift')).not.toThrow();
  });

  test('every sound in the list can be played', () => {
    const s = fresh();
    for (const n of SOUND_NAMES) expect(() => s.playSound(n)).not.toThrow();
    expect(mockCreated.filter((p) => p.play.mock.calls.length > 0).length).toBeGreaterThanOrEqual(SOUND_NAMES.length);
  });

  test('audio mode: mixes with other audio, and the silent switch follows the setting', () => {
    const s = fresh();
    s.applyAudioMode(false);
    expect(mockSetMode).toHaveBeenLastCalledWith({ playsInSilentMode: false, interruptionMode: 'mixWithOthers', shouldPlayInBackground: false });
    s.applyAudioMode(false);
    expect(mockSetMode).toHaveBeenCalledTimes(1); // unchanged: not set again
    s.applyAudioMode(true);
    expect(mockSetMode).toHaveBeenLastCalledWith({ playsInSilentMode: true, interruptionMode: 'mixWithOthers', shouldPlayInBackground: false });
    expect(mockSetMode).toHaveBeenCalledTimes(2);
  });

  test('warming up gets the busy sounds ready and sets the audio mode', () => {
    const s = fresh();
    s.warmUpSounds(false);
    expect(mockSetMode).toHaveBeenCalledTimes(1);
    expect(mockCreated.length).toBeGreaterThanOrEqual(22); // every sound the game plays often, with spares for the busy ones
    const before = mockCreated.length;
    s.playSound('right5'); // already ready: no new player
    expect(mockCreated.length).toBe(before);
  });
});

describe('tile-turn feedback', () => {
  test('the click is one of six variants, never the same one twice in a row', () => {
    jest.resetModules();
    const played: string[] = [];
    jest.doMock('../sound', () => ({ playSound: (n: string) => played.push(n) }));
    jest.doMock('expo-haptics', () => ({ selectionAsync: () => Promise.resolve(), notificationAsync: () => Promise.resolve(), NotificationFeedbackType: { Success: 's', Error: 'e' } }));
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { tapFeedback } = require('../feedback') as typeof import('../feedback');
    for (let i = 0; i < 300; i++) tapFeedback();
    expect(played).toHaveLength(300);
    for (let i = 1; i < played.length; i++) expect(played[i]).not.toBe(played[i - 1]);
    expect(new Set(played)).toEqual(new Set(['turn1', 'turn2', 'turn3', 'turn4', 'turn5', 'turn6']));
  });
});
