// Saves the player's progress on the device, so stars, records and Workshop purchases
// survive closing the app.
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { RunRecord } from './game';
import type { EndlessMode, TierKey } from './levels';
import { CURRENT_NEWS, DEFAULT_META, mergeMeta, Meta } from './meta';
import { DEFAULT_EQUIPPED, DEFAULT_OWNED, Equipped, Owned } from './skins';

const KEY = 'twirly-tiles:save:v1';

export type Save = {
  /** Best stars per Shapes/Twists level id. */
  best: Record<number, number>;
  /** Classic boards: stars earned so far (progress, never goes down) and next color set. */
  tierStars: Record<TierKey, number>;
  tierPalette: Record<TierKey, number>;
  /**
   * Shapes/Twists: the color set (index into its list) of each level's next round, by level id. It
   * only moves on when a round is finished, so leaving and reopening keeps the same colors.
   */
  levelScheme: Record<number, number>;
  survivalBest: Record<EndlessMode, RunRecord>;
  /** Spendable stars (Workshop). Separate from stars earned, so spending never undoes progress. */
  starWallet: number;
  /** Spendable crowns, earned from weekly league placement. */
  crowns: number;
  shields: number;
  owned: Owned;
  equipped: Equipped;
  premium: boolean;
  /** Daily clue budget: clues used on `day` (local date). Refills when the day changes. */
  clueDay: { day: string; used: number };
  /** Free players: Endless runs started on `day` (local date). */
  endlessDay: { day: string; runs: number };
  /** Profile, League, trophies, titles, history, settings (see meta.ts). */
  meta: Meta;
};

export const EMPTY_SAVE: Save = {
  best: {},
  tierStars: { 2: 0, 23: 0, 3: 0, 4: 0, 5: 0 },
  tierPalette: { 2: 0, 23: 0, 3: 0, 4: 0, 5: 0 },
  levelScheme: {},
  survivalBest: { grow: { rounds: 0, ms: 0 }, classic: { rounds: 0, ms: 0 }, league: { rounds: 0, ms: 0 }, cup: { rounds: 0, ms: 0 }, cupFinal: { rounds: 0, ms: 0 } },
  starWallet: 0,
  crowns: 0,
  shields: 0,
  owned: DEFAULT_OWNED,
  equipped: DEFAULT_EQUIPPED,
  premium: false,
  clueDay: { day: '', used: 0 },
  endlessDay: { day: '', runs: 0 },
  meta: DEFAULT_META,
};

/** Today's local date as "2026-11-25" (daily clues and free Endless runs reset at local midnight). */
export function localDay(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Load the save; missing or unreadable data falls back to a fresh start (field by field). */
export async function loadSave(): Promise<Save> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    // A fresh install: nothing new to tell, so the current "What's new" counts as seen.
    if (!raw) return { ...EMPTY_SAVE, meta: { ...EMPTY_SAVE.meta, newsSeen: CURRENT_NEWS } };
    return normalizeSave(JSON.parse(raw));
  } catch {
    return EMPTY_SAVE;
  }
}

/** Fill in anything missing from an older or partial save (also used for the cloud save). */
export function normalizeSave(raw: unknown): Save {
  const data = (raw && typeof raw === 'object' ? raw : {}) as Partial<Save>;
  return {
    ...EMPTY_SAVE,
    ...data,
    // Saves from before 2 by 2 and 2 by 3 have no entries for them.
    tierStars: { ...EMPTY_SAVE.tierStars, ...data.tierStars },
    tierPalette: { ...EMPTY_SAVE.tierPalette, ...data.tierPalette },
    owned: { ...EMPTY_SAVE.owned, ...data.owned },
    equipped: { ...EMPTY_SAVE.equipped, ...data.equipped },
    survivalBest: { ...EMPTY_SAVE.survivalBest, ...data.survivalBest },
    meta: mergeMeta(data.meta),
  };
}

export async function writeSave(save: Save) {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // Saving is best effort; the game keeps working in memory.
  }
}
