// Haptic feedback (vibration). Sounds come later. Respects the Settings switch via FEEDBACK.haptics,
// which App keeps in sync with the saved settings. Does nothing on web.
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

export const FEEDBACK = { haptics: true };

const on = () => FEEDBACK.haptics && Platform.OS !== 'web';

/** A tile turned. */
export function tapFeedback() {
  if (on()) Haptics.selectionAsync().catch(() => {});
}

/** Check result: all right, or something wrong. */
export function resultFeedback(ok: boolean) {
  if (on()) Haptics.notificationAsync(ok ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error).catch(() => {});
}
