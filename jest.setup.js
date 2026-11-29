// Runs before every test file. The real audio library needs a phone, so tests get a stand-in that
// makes no sound. (src/__tests__/sounds.test.ts replaces it with a version that records what's played.)
jest.mock('expo-audio', () => ({
  createAudioPlayer: () => ({ volume: 1, play() {}, seekTo: () => Promise.resolve() }),
  setAudioModeAsync: () => Promise.resolve(),
}));
