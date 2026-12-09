// Music ducking (src/music.ts): important sounds dip the music quickly, then it comes back gently.
import { describe, expect, jest, test } from '@jest/globals';

type MockPlayer = { volume: number; loop: boolean; playing: boolean; play: () => void; pause: () => void };
const mockPlayers: MockPlayer[] = [];
jest.mock('expo-audio', () => ({
  createAudioPlayer: () => {
    const p: MockPlayer = {
      volume: 1,
      loop: false,
      playing: false,
      play() {
        p.playing = true;
      },
      pause() {
        p.playing = false;
      },
    };
    mockPlayers.push(p);
    return p;
  },
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const music = require('../music') as typeof import('../music');

describe('volume steps', () => {
  const L = 0.3;

  test('a dip reaches its low level in about 80 ms (two steps)', () => {
    let v = L;
    v = music.nextVolume(v, L * music.DUCK_LEVEL, L, true);
    expect(v).toBeGreaterThan(L * music.DUCK_LEVEL);
    v = music.nextVolume(v, L * music.DUCK_LEVEL, L, true);
    expect(v).toBeCloseTo(L * music.DUCK_LEVEL, 6);
  });

  test('coming back takes about 400 ms (eight or nine 50 ms steps), never overshooting', () => {
    let v = L * music.DUCK_LEVEL;
    let steps = 0;
    while (v < L && steps < 50) {
      v = music.nextVolume(v, L, L, true);
      steps++;
    }
    expect(steps).toBeGreaterThanOrEqual(8);
    expect(steps).toBeLessThanOrEqual(9);
    expect(v).toBe(L);
  });

  test('a normal track fade is slower than a dip', () => {
    const fadeStep = L - music.nextVolume(L, 0, L, false);
    const duckStep = L - music.nextVolume(L, L * music.DUCK_LEVEL, L, true);
    expect(duckStep).toBeGreaterThan(fadeStep);
  });
});

describe('ducking the playing track', () => {
  test('does nothing when no music is on', () => {
    expect(() => music.duckMusic(500)).not.toThrow();
    expect(mockPlayers).toHaveLength(0);
  });

  test('dips while a sound plays, then comes back to the full level', () => {
    jest.useFakeTimers();
    music.setMusic('focus');
    jest.advanceTimersByTime(2000); // faded in
    const p = mockPlayers[0];
    const full = p.volume;
    expect(full).toBeGreaterThan(0);

    music.duckMusic(500);
    jest.advanceTimersByTime(150);
    expect(p.volume).toBeCloseTo(full * music.DUCK_LEVEL, 5);
    expect(p.playing).toBe(true); // dipped, never stopped

    jest.advanceTimersByTime(1200); // the dip ended and it came back
    expect(p.volume).toBeCloseTo(full, 5);

    // Several sounds in a row: the dip lasts until the last one ends.
    music.duckMusic(300);
    jest.advanceTimersByTime(200);
    music.duckMusic(300);
    jest.advanceTimersByTime(200);
    expect(p.volume).toBeCloseTo(full * music.DUCK_LEVEL, 5);
    jest.advanceTimersByTime(1000);
    expect(p.volume).toBeCloseTo(full, 5);

    music.setMusic(null);
    jest.advanceTimersByTime(2000);
    jest.useRealTimers();
  });
});
