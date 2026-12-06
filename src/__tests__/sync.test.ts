import { describe, expect, jest, test } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CURRENT_NEWS, DEFAULT_META } from '../meta';
import { EMPTY_SAVE, loadSave, normalizeSave, Save, writeSave } from '../storage';
import { mergeSaves } from '../sync';

// storage.ts uses AsyncStorage; tests use the library's in-memory stand-in (jest moves this above the imports).
// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

const save = (over: Partial<Save> = {}): Save => ({ ...EMPTY_SAVE, ...over, meta: { ...DEFAULT_META, ...(over.meta ?? {}) } });

describe('mergeSaves (cloud save)', () => {
  test('numbers keep the higher value', () => {
    const local = save({ best: { 8: 3, 10: 1 }, tierStars: { 2: 9, 23: 0, 3: 40, 4: 2, 5: 0 }, starWallet: 50, crowns: 5, shields: 1 });
    const cloud = save({ best: { 8: 1, 10: 2, 11: 3 }, tierStars: { 2: 4, 23: 3, 3: 30, 4: 9, 5: 0 }, starWallet: 80, crowns: 2, shields: 2 });
    const m = mergeSaves(local, cloud);
    expect(m.best).toEqual({ 8: 3, 10: 2, 11: 3 });
    expect(m.tierStars).toEqual({ 2: 9, 23: 3, 3: 40, 4: 9, 5: 0 });
    expect([m.starWallet, m.crowns, m.shields]).toEqual([80, 5, 2]);
  });

  test("a level's next color set follows this phone, and other phones' levels are kept", () => {
    const merged = mergeSaves(save({ levelScheme: { 8: 3 } }), save({ levelScheme: { 8: 1, 14: 2 } }));
    expect(merged.levelScheme).toEqual({ 8: 3, 14: 2 });
  });

  test('owned items are combined without duplicates; equipped follows this phone', () => {
    const local = save({ owned: { woods: ['birch', 'cherry'], animations: ['none'], banners: ['none', 'space'] }, equipped: { wood: 'cherry', animation: 'none', banner: 'space' } });
    const cloud = save({ owned: { woods: ['birch', 'teal'], animations: ['none', 'flip'], banners: ['none'] }, equipped: { wood: 'teal', animation: 'flip', banner: 'none' } });
    const m = mergeSaves(local, cloud);
    expect(m.owned.woods.sort()).toEqual(['birch', 'cherry', 'teal']);
    expect(m.owned.animations.sort()).toEqual(['flip', 'none']);
    expect(m.equipped).toEqual(local.equipped);
  });

  test('Endless records keep the better run', () => {
    const local = save({ survivalBest: { grow: { rounds: 5, ms: 9000 }, classic: { rounds: 3, ms: 4000 }, league: { rounds: 0, ms: 0 }, cup: { rounds: 0, ms: 0 }, cupFinal: { rounds: 0, ms: 0 } } });
    const cloud = save({ survivalBest: { grow: { rounds: 5, ms: 7000 }, classic: { rounds: 2, ms: 1000 }, league: { rounds: 0, ms: 0 }, cup: { rounds: 0, ms: 0 }, cupFinal: { rounds: 0, ms: 0 } } });
    const m = mergeSaves(local, cloud);
    expect(m.survivalBest.grow).toEqual({ rounds: 5, ms: 7000 });
    expect(m.survivalBest.classic).toEqual({ rounds: 3, ms: 4000 });
  });

  test('trophies, titles and history are combined; history sorted by week', () => {
    const t = (id: string, week: number) => ({ id, week, place: 1 as const, rank: 'Bronze' as const, kind: 'weekly' as const });
    const h = (week: number) => ({ week, rank: 'Bronze' as const, place: 3, size: 30, outcome: 'stay' as const, crowns: 5 });
    const local = save({ meta: { ...DEFAULT_META, trophies: [t('a', 3)], titles: ['Week 3 Champion'], history: [h(5), h(3)] } });
    const cloud = save({ meta: { ...DEFAULT_META, trophies: [t('a', 3), t('b', 4)], titles: ['Week 4 Champion'], history: [h(4)], tutorialDone: true } });
    const m = mergeSaves(local, cloud);
    expect(m.meta.trophies.map((x) => x.id)).toEqual(['a', 'b']);
    expect(m.meta.titles.sort()).toEqual(['Week 3 Champion', 'Week 4 Champion']);
    expect(m.meta.history.map((x) => x.week)).toEqual([3, 4, 5]);
    expect(m.meta.tutorialDone).toBe(true);
  });

  test('League rank: the higher rank wins, unless one side changed it by hand more recently', () => {
    const league = (rank: 'Bronze' | 'Gold', rankSetAt?: number) => ({ meta: { ...DEFAULT_META, league: { ...DEFAULT_META.league, rank, rankSetAt } } });
    expect(mergeSaves(save(league('Bronze')), save(league('Gold'))).meta.league.rank).toBe('Gold');
    // Moved down to Bronze by hand on this phone: it stays down after the sync.
    expect(mergeSaves(save(league('Bronze', 2000)), save(league('Gold'))).meta.league.rank).toBe('Bronze');
    expect(mergeSaves(save(league('Bronze', 1000)), save(league('Gold', 2000))).meta.league.rank).toBe('Gold');
  });

  test("regular syncs keep this phone's wallet (spending isn't undone) but still pick up trophies", () => {
    const t = { id: 'gift', week: 45, place: 1 as const, rank: 'Silver' as const, kind: 'weekly' as const };
    const local = save({ starWallet: 20, crowns: 0 }); // just spent stars
    const cloud = save({ starWallet: 120, crowns: 50, meta: { ...DEFAULT_META, trophies: [t] } });
    const m = mergeSaves(local, cloud, 'update');
    expect([m.starWallet, m.crowns]).toEqual([20, 0]);
    expect(m.meta.trophies.map((x) => x.id)).toEqual(['gift']);
    expect(mergeSaves(m, cloud, 'update')).toEqual(m); // stable: merging again changes nothing
  });

  test('daily counters keep the later day', () => {
    const m = mergeSaves(save({ clueDay: { day: '2026-11-29', used: 1 } }), save({ clueDay: { day: '2026-11-28', used: 5 } }));
    expect(m.clueDay).toEqual({ day: '2026-11-29', used: 1 });
  });
});

describe('normalizeSave (old or partial saves)', () => {
  test('fills in everything missing', () => {
    const s = normalizeSave({ starWallet: 12, owned: { woods: ['birch', 'ebony'] }, meta: { tutorialDone: true } });
    expect(s.starWallet).toBe(12);
    expect(s.owned.woods).toEqual(['birch', 'ebony']);
    expect(s.owned.animations).toEqual(EMPTY_SAVE.owned.animations);
    expect(s.meta.tutorialDone).toBe(true);
    expect(s.meta.settings.notify).toEqual(DEFAULT_META.settings.notify);
  });

  test('a save from before 2 by 2 and 2 by 3 gets empty ones and keeps its other boards', () => {
    const s = normalizeSave({ tierStars: { 3: 50, 4: 23, 5: 0 }, tierPalette: { 3: 3, 4: 2, 5: 0 } });
    expect(s.tierStars).toEqual({ 2: 0, 23: 0, 3: 50, 4: 23, 5: 0 });
    expect(s.tierPalette).toEqual({ 2: 0, 23: 0, 3: 3, 4: 2, 5: 0 });
  });

  test("\"What's new\": a save from before it existed hasn't seen it", () => {
    expect(normalizeSave({ starWallet: 3, meta: { tutorialDone: true } }).meta.newsSeen).toBeNull();
    expect(normalizeSave({ meta: { newsSeen: CURRENT_NEWS } }).meta.newsSeen).toBe(CURRENT_NEWS);
  });

  test('garbage becomes an empty save', () => {
    expect(normalizeSave(null)).toEqual(EMPTY_SAVE);
    expect(normalizeSave('nope')).toEqual(EMPTY_SAVE);
  });
});

describe('loadSave and "What\'s new"', () => {
  test('a fresh install counts it as seen (only players who update get the window)', async () => {
    await AsyncStorage.clear();
    expect((await loadSave()).meta.newsSeen).toBe(CURRENT_NEWS);
  });

  test('a phone with an older save gets the window once', async () => {
    await AsyncStorage.clear();
    // What an app from before this update saved: no newsSeen at all.
    const { newsSeen: _drop, ...oldMeta } = { ...DEFAULT_META, tutorialDone: true };
    await AsyncStorage.setItem('twirly-tiles:save:v1', JSON.stringify({ ...EMPTY_SAVE, meta: oldMeta }));
    const before = await loadSave();
    expect(before.meta.newsSeen).toBeNull();
    // Closing the window saves it as seen; the next start doesn't show it again.
    await writeSave({ ...before, meta: { ...before.meta, newsSeen: CURRENT_NEWS } });
    expect((await loadSave()).meta.newsSeen).toBe(CURRENT_NEWS);
  });
});
