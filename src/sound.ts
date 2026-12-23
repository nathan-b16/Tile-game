// Sound effects (docs/sounds-and-goals-plan.md). All sounds are made by
// tools/make-sounds.cjs, except the hooray (assets/sounds/LICENSES.md). Uses expo-audio (works in Expo Go).
//
// - `SOUND.enabled` and `SOUND.onSilent` follow Settings; App keeps them in sync every render.
// - No delay on play: every sound has a few players that are rewound to the start as soon as they
//   finish, so `play()` starts at once (seeking first and then playing made the phone wait).
//   The audio session stays on between sounds, and files are loaded fully before the first play.
// - Audio never throws into the game: any error is swallowed and the game goes on in silence.
import { AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { duckMusic } from './music';
import type { SoundName } from './soundNames';

export const SOUND = {
  /** Settings → Sounds. */
  enabled: true,
  /** Settings → "Sounds when phone is on silent". Off = the phone's silent switch mutes the game. */
  onSilent: false,
};

const FILES: Record<SoundName, number> = {
  turn1: require('../assets/sounds/turn1.wav'),
  turn2: require('../assets/sounds/turn2.wav'),
  turn3: require('../assets/sounds/turn3.wav'),
  turn4: require('../assets/sounds/turn4.wav'),
  turn5: require('../assets/sounds/turn5.wav'),
  turn6: require('../assets/sounds/turn6.wav'),
  right0: require('../assets/sounds/right0.wav'),
  right1: require('../assets/sounds/right1.wav'),
  right2: require('../assets/sounds/right2.wav'),
  right3: require('../assets/sounds/right3.wav'),
  right4: require('../assets/sounds/right4.wav'),
  right5: require('../assets/sounds/right5.wav'),
  right6: require('../assets/sounds/right6.wav'),
  right7: require('../assets/sounds/right7.wav'),
  right8: require('../assets/sounds/right8.wav'),
  right9: require('../assets/sounds/right9.wav'),
  right10: require('../assets/sounds/right10.wav'),
  right11: require('../assets/sounds/right11.wav'),
  right12: require('../assets/sounds/right12.wav'),
  right13: require('../assets/sounds/right13.wav'),
  correct: require('../assets/sounds/correct.wav'),
  incorrect: require('../assets/sounds/incorrect.wav'),
  hooray: require('../assets/sounds/hooray.wav'),
  tap: require('../assets/sounds/tap.wav'),
  tick: require('../assets/sounds/tick.wav'),
  heartbeat: require('../assets/sounds/heartbeat.wav'),
  whoosh: require('../assets/sounds/whoosh.wav'),
  shield: require('../assets/sounds/shield.wav'),
  streak: require('../assets/sounds/streak.wav'),
  promote: require('../assets/sounds/promote.wav'),
  trophy: require('../assets/sounds/trophy.wav'),
  gift: require('../assets/sounds/gift.wav'),
};

/**
 * Players per sound: enough that one is always rewound and ready, even when the sound repeats
 * faster than it lasts (quick tile turns).
 */
const POOL_SIZE: Partial<Record<SoundName, number>> = { turn1: 2, turn2: 2, turn3: 2, turn4: 2, turn5: 2, turn6: 2, tap: 3, tick: 2, correct: 2, heartbeat: 2 };
/** Sounds made ready at startup, so the busiest ones have no delay the first time. */
const HOT: SoundName[] = [
  'turn1', 'turn2', 'turn3', 'turn4', 'turn5', 'turn6',
  'right0', 'right1', 'right2', 'right3', 'right4', 'right5', 'right6', 'right7', 'right8', 'right9', 'right10', 'right11', 'right12', 'right13',
  'tap', 'tick', 'heartbeat', 'whoosh', 'correct', 'incorrect', 'hooray',
];

/**
 * Music ducking: these sounds dip the background music for about as long as they last (ms), so
 * they stand out. Tile turns and button taps don't: dipping on every tap would make it pump.
 */
export const DUCK_MS: Partial<Record<SoundName, number>> = {
  correct: 500, incorrect: 600, hooray: 2300, heartbeat: 400, whoosh: 300, shield: 1000, streak: 1300, promote: 2000, trophy: 2200, gift: 1300,
  ...Object.fromEntries(Array.from({ length: 14 }, (_, i) => [`right${i}`, 420])),
};

/** A player and whether it sits at the start, ready to play at once. */
type Slot = { player: AudioPlayer; ready: boolean };
type Pool = { slots: Slot[]; next: number };
const pools = new Map<SoundName, Pool>();

function makeSlot(name: SoundName): Slot {
  const player = createAudioPlayer(FILES[name], {
    // Keep the audio session on between sounds (turning it back on costs a moment on iPhone).
    keepAudioSessionActive: true,
    // Load the whole file before playing (in development the files come from the dev server).
    downloadFirst: true,
    updateInterval: 1000,
  });
  const slot: Slot = { player, ready: true };
  // When a sound ends, rewind it right away so the next play starts with no wait.
  player.addListener('playbackStatusUpdate', (s) => {
    if (s.didJustFinish) {
      player.pause();
      Promise.resolve(player.seekTo(0))
        .then(() => {
          slot.ready = true;
        })
        .catch(() => {});
    }
  });
  return slot;
}

function poolFor(name: SoundName): Pool {
  let pool = pools.get(name);
  if (!pool) {
    pool = { slots: Array.from({ length: POOL_SIZE[name] ?? 1 }, () => makeSlot(name)), next: 0 };
    pools.set(name, pool);
  }
  return pool;
}

/** When the last big sound (the ones in DUCK_MS) will have finished. */
let freeAt = 0;

/** Play a sound now. Does nothing when sounds are off. */
export function playSound(name: SoundName, volume = 1) {
  if (!SOUND.enabled) return;
  try {
    const pool = poolFor(name);
    // A rewound player starts instantly. Only if every one is busy, restart the oldest.
    let slot = pool.slots.find((s) => s.ready);
    if (!slot) {
      slot = pool.slots[pool.next];
      pool.next = (pool.next + 1) % pool.slots.length;
      Promise.resolve(slot.player.seekTo(0)).catch(() => {});
    }
    slot.ready = false;
    slot.player.volume = Math.max(0, Math.min(1, volume));
    slot.player.play();
    const duck = DUCK_MS[name];
    if (duck) {
      duckMusic(duck);
      freeAt = Math.max(freeAt, Date.now() + duck);
    }
  } catch {
    // No sound is never a reason to stop the game.
  }
}

/**
 * Play a sound after the big one that is playing now, so they never overlap: Check's note, then the
 * hooray, then a shield or a gift from the server.
 */
export function playInTurn(name: SoundName) {
  const wait = freeAt - Date.now();
  if (!SOUND.enabled || wait <= 0) return playSound(name);
  freeAt += DUCK_MS[name] ?? 0; // the next one waits for this one too
  setTimeout(() => playSound(name), wait);
}

let appliedOnSilent: boolean | null = null;

/**
 * Sound effects mix with whatever the player is already listening to (a podcast keeps going).
 * `onSilent` decides whether the phone's silent switch mutes us.
 */
export function applyAudioMode(onSilent: boolean) {
  if (appliedOnSilent === onSilent) return;
  appliedOnSilent = onSilent;
  try {
    Promise.resolve(setAudioModeAsync({ playsInSilentMode: onSilent, interruptionMode: 'mixWithOthers', shouldPlayInBackground: false }))
      .then(() => {
        // Changing the mode can reset players on some phones: rewind them all so they're ready.
        pools.forEach((pool) => pool.slots.forEach((s) => Promise.resolve(s.player.seekTo(0)).then(() => (s.ready = true)).catch(() => {})));
      })
      .catch(() => {});
  } catch {
    // ignore
  }
}

/** Call once settings are loaded: sets the audio mode and gets the busy sounds ready. */
export function warmUpSounds(onSilent: boolean) {
  applyAudioMode(onSilent);
  try {
    HOT.forEach(poolFor);
  } catch {
    // ignore
  }
}

/** For tests: forget every player and the audio mode. */
export function resetSoundsForTests() {
  pools.clear();
  freeAt = 0;
  appliedOnSilent = null;
}
