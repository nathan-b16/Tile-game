/**
 * The testing controls (Unlock everything, Premium switch, +stars/crowns, Gold burst, store events,
 * Reset everything) in the All games drawer, the Workshop and Settings.
 *
 * Off everywhere for the closed test and launch (decided 2026-12-02): testers play as free players.
 * The code stays in place; to bring the controls back while developing, set this to
 * `__DEV__` (only `npx expo start`), or `__DEV__ || Updates.channel === 'preview'`
 * (also preview builds, with `import * as Updates from 'expo-updates'`).
 */
export const TESTING: boolean = false;
