// Background music (tools/make-music.cjs makes the loops). Quiet on purpose: it sits under the
// sound effects and never pulls focus from the board.
//
// - 'chill' on the home screen and menus, 'focus' in puzzles, 'drive' (with drums) in Endless runs.
// - Switching tracks crossfades; the music pauses when the app leaves the screen.
// - Ducking: important sounds (the check wave, results, rewards) dip the music for a moment so
//   they stand out (duckMusic, called by sound.ts).
// - Like sound.ts, nothing here ever throws into the game.
import { AudioPlayer, createAudioPlayer } from 'expo-audio';
import { AppState, Platform } from 'react-native';

export type Track = 'chill' | 'focus' | 'drive';

const FILES: Record<Track, number> = {
  chill: require('../assets/music/chill.wav'),
  focus: require('../assets/music/focus.wav'),
  drive: require('../assets/music/drive.wav'),
};

/** Music level (0–1). Low, so taps, notes and the countdown stay clear on top. */
const LEVEL: Record<Track, number> = { chill: 0.28, focus: 0.26, drive: 0.32 };
const FADE_MS = 900;
const STEP_MS = 50;
/** While ducked, the music sits at this share of its level. */
export const DUCK_LEVEL = 0.55;
/** How fast it dips (ms, quick so the sound is clear from its start) and comes back (ms, gentle). */
const DUCK_DOWN_MS = 80;
const DUCK_UP_MS = 400;
/** Until when (Date.now()) the music stays dipped. */
let duckUntil = 0;

const players = new Map<Track, AudioPlayer>();
const vol = new Map<Track, number>();
let wanted: Track | null = null;
let foreground = AppState.currentState !== 'background';
let timer: ReturnType<typeof setInterval> | null = null;

function playerFor(t: Track) {
  let p = players.get(t);
  if (!p) {
    p = createAudioPlayer(FILES[t], { keepAudioSessionActive: true, downloadFirst: true });
    p.loop = true;
    p.volume = 0;
    players.set(t, p);
    vol.set(t, 0);
  }
  return p;
}

/**
 * The next volume, one step from `v` toward `target`. Track fades take FADE_MS from silence to the
 * full level; ducking moves faster (DUCK_DOWN_MS down, DUCK_UP_MS back up).
 */
export function nextVolume(v: number, target: number, level: number, ducking: boolean) {
  const span = ducking ? level * (1 - DUCK_LEVEL) : level;
  const ms = ducking ? (target < v ? DUCK_DOWN_MS : DUCK_UP_MS) : FADE_MS;
  const delta = (span * STEP_MS) / ms;
  return v < target ? Math.min(target, v + delta) : Math.max(target, v - delta);
}

/** One fade step: the wanted track moves toward its level (dipped while ducked), the others toward silence. */
function step() {
  let moving = false;
  const ducked = Date.now() < duckUntil;
  players.forEach((p, t) => {
    const playing = foreground && t === wanted;
    const target = playing ? LEVEL[t] * (ducked ? DUCK_LEVEL : 1) : 0;
    const v = vol.get(t) ?? 0;
    // A playing track between its dipped level and its full one is ducking (or coming back from it).
    const ducking = playing && v >= LEVEL[t] * DUCK_LEVEL - 1e-6;
    const next = nextVolume(v, target, LEVEL[t], ducking);
    if (next !== target) moving = true;
    vol.set(t, next);
    try {
      p.volume = next;
      // Set again each time: some players (the web one after it finishes loading) forget it.
      if (!p.loop) p.loop = true;
      if (next > 0 && !p.playing) p.play();
      if (next === 0 && p.playing) p.pause();
    } catch {
      // ignore
    }
  });
  if (ducked) moving = true; // keep stepping, so the music comes back when the dip ends
  if (!moving && timer) {
    clearInterval(timer);
    timer = null;
  }
}

function fade() {
  if (!timer) timer = setInterval(step, STEP_MS);
  step();
}

/**
 * Dip the music for `ms` milliseconds (then it comes back gently). Several dips in a row just
 * make it last longer. Does nothing when no music is playing.
 */
export function duckMusic(ms: number) {
  if (!wanted || !foreground || players.size === 0) return;
  duckUntil = Math.max(duckUntil, Date.now() + ms);
  fade();
}

/** Which music should play now (null = none). Safe to call on every render. */
export function setMusic(track: Track | null) {
  if (track === wanted) return;
  wanted = track;
  try {
    if (track) playerFor(track);
  } catch {
    return;
  }
  fade();
}

// Leaving the app (home button, app switcher, screen off): stop at once. No fade here, because
// phones freeze timers in the background, so a fade would never finish and the music would go on.
// Coming back: fade in again.
AppState.addEventListener('change', (s) => {
  const fg = s === 'active';
  if (fg === foreground) return;
  foreground = fg;
  if (fg) {
    fade();
    return;
  }
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
  players.forEach((p, t) => {
    vol.set(t, 0);
    try {
      p.volume = 0;
      p.pause();
    } catch {
      // ignore
    }
  });
});

// Browsers only allow sound after the first tap: try again then.
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  window.addEventListener(
    'pointerdown',
    () => {
      players.forEach((p, t) => {
        if (t === wanted && foreground) {
          try {
            p.play();
          } catch {
            // ignore
          }
        }
      });
    },
    { once: true },
  );
}
