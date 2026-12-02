// Background music (tools/make-music.cjs makes the loops). Quiet on purpose: it sits under the
// sound effects and never pulls focus from the board.
//
// - 'chill' on the home screen and menus, 'focus' in puzzles, 'drive' (with drums) in Endless runs.
// - Switching tracks crossfades; the music pauses when the app leaves the screen.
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

/** One fade step: the wanted track moves toward its level, the others toward silence. */
function step() {
  let moving = false;
  players.forEach((p, t) => {
    const target = foreground && t === wanted ? LEVEL[t] : 0;
    const v = vol.get(t) ?? 0;
    const next = v < target ? Math.min(target, v + (LEVEL[t] * STEP_MS) / FADE_MS) : Math.max(target, v - (LEVEL[t] * STEP_MS) / FADE_MS);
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
  if (!moving && timer) {
    clearInterval(timer);
    timer = null;
  }
}

function fade() {
  if (!timer) timer = setInterval(step, STEP_MS);
  step();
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
