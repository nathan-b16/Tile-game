// Feedback for taps and results: a light vibration (phones only) and a sound. Both follow their own
// Settings switch: FEEDBACK.haptics here, SOUND.enabled in sound.ts. App keeps them in sync.
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { playSound } from './sound';
import { TURN_VARIANTS, type SoundName } from './soundNames';

export const FEEDBACK = { haptics: true };

const on = () => FEEDBACK.haptics && Platform.OS !== 'web';

let lastTurn = 0;

/**
 * A tile turned: a light tap and a wooden click, one of six a little higher or lower each (picked
 * at random, never the same twice in a row), so fast tapping never sounds like a machine.
 */
export function tapFeedback() {
  if (on()) Haptics.selectionAsync().catch(() => {});
  lastTurn = (lastTurn + 1 + Math.floor(Math.random() * (TURN_VARIANTS - 1))) % TURN_VARIANTS; // any of the other five
  playSound(`turn${lastTurn + 1}` as SoundName);
}

/** You tapped Check: one sound for the result, and a happy or a "not quite" buzz to match. */
export function resultFeedback(sound: SoundName) {
  if (on()) Haptics.notificationAsync(sound !== 'incorrect' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error).catch(() => {});
  playSound(sound);
}
