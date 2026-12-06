// Update required: store copies of the app too old to keep playing are sent to Google Play.
//
// How it reaches phones that don't have this code yet: an update (EAS Update) carries it to them,
// and it then sees they're an old build. Builds from before 2026-12-06 don't include the
// expo-application module at all, so a missing module means "old build". Newer builds read their
// build number (android.versionCode, set by EAS) and compare it with MIN_ANDROID_BUILD.
//
// Only store copies are checked (the `production` channel): never Expo Go, the development server
// or the test app (`preview` channel).
import { requireOptionalNativeModule } from 'expo';
import * as Updates from 'expo-updates';
import { Linking, Platform } from 'react-native';

/**
 * The lowest Android build number (versionCode) that can still play. 0 = any build that has the
 * check. To require a newer one later: set it to that build's number (Play Console → App bundle
 * explorer, or the build page on expo.dev), and send the update only after that build is on
 * Google Play.
 */
export const MIN_ANDROID_BUILD = 0;

export const PLAY_PACKAGE = 'com.twirlytiles.app';

/** True when this copy of the app must be updated on Google Play before it can be played. */
export function needsStoreUpdate(): boolean {
  if (__DEV__ || Platform.OS !== 'android') return false;
  if (!Updates.isEnabled || Updates.channel !== 'production') return false;
  const app = requireOptionalNativeModule<{ nativeBuildVersion?: string | null }>('ExpoApplication');
  if (!app) return true; // built before this check existed
  return isTooOld(app.nativeBuildVersion ?? null, MIN_ANDROID_BUILD);
}

/** A build number below `min` is too old. One that can't be read never blocks the player. */
export function isTooOld(buildVersion: string | null, min: number) {
  const n = Number(buildVersion);
  return buildVersion !== null && Number.isFinite(n) && n < min;
}

/** Open the app's Google Play page (the Play Store app, else the website). */
export async function openPlayStore() {
  try {
    await Linking.openURL(`market://details?id=${PLAY_PACKAGE}`);
  } catch {
    await Linking.openURL(`https://play.google.com/store/apps/details?id=${PLAY_PACKAGE}`);
  }
}
