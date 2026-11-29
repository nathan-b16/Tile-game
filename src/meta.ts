// Player "meta" state: profile, League standing, trophies, titles, history, settings.
// Kept on the device for now; moves to the account in the cloud once the backend exists
// (see docs/league-system.md and docs/app-screens.md).
import type { CupEntry } from './cup';
import type { RunRecord } from './game';

export const RANKS = ['Pine', 'Oak', 'Walnut', 'Ebony', 'Gold Leaf'] as const;
export type Rank = (typeof RANKS)[number];

export type Trophy = { id: string; week: number; place: 1 | 2 | 3; rank: Rank; kind: 'weekly' | 'monthly' | 'cup' };
export type HistoryEntry = { week: number; rank: Rank; place: number; size: number; outcome: 'up' | 'stay' | 'down'; crowns: number };

export type Meta = {
  profile: {
    signedIn: boolean;
    provider: 'apple' | 'google' | 'email' | null;
    name: string | null;
    birthYear: number | null;
    /** Time of the last rename (one free rename every 30 days). */
    renamedAt: number | null;
  };
  league: {
    rank: Rank;
    /** When the rank was last changed by hand (Settings → Testing); the newer change wins in sync. */
    rankSetAt?: number;
    /** Week the stats below belong to (see weekInfo). */
    weekId: string;
    /** Best League Run this week. */
    best: RunRecord;
    /** League Runs started today (UTC day), 3 allowed. */
    runsDay: { day: string; used: number };
    /** Has seen "How the League works" once. */
    seenIntro: boolean;
  };
  trophies: Trophy[];
  titles: string[];
  /** Title shown under the name (null = none). */
  title: string | null;
  history: HistoryEntry[];
  settings: {
    haptics: boolean;
    sound: boolean;
    /** Play sounds even when the phone's silent switch is on. Off by default: silent means silent. */
    soundOnSilent: boolean;
    /** A different shape on every color, for color-blind players. */
    symbols: boolean;
    notify: { weekStart: boolean; runsReminder: boolean; weekEnding: boolean; results: boolean };
  };
  tutorialDone: boolean;
  /** Your place in the Champions' Cup (testing only until qualifying is online). */
  cup: CupEntry | null;
  /** Cups you won: number and when (for the Hall of Fame). */
  cupWins: number[];
  /** A (test) Premium purchase was made, so "Restore purchases" can bring it back. */
  purchasedPremium: boolean;
};

export const DEFAULT_META: Meta = {
  profile: { signedIn: false, provider: null, name: null, birthYear: null, renamedAt: null },
  league: { rank: 'Pine', weekId: '', best: { rounds: 0, ms: 0 }, runsDay: { day: '', used: 0 }, seenIntro: false },
  trophies: [],
  titles: [],
  title: null,
  history: [],
  settings: {
    haptics: true,
    sound: true,
    soundOnSilent: false,
    symbols: false,
    notify: { weekStart: true, runsReminder: false, weekEnding: true, results: true },
  },
  tutorialDone: false,
  purchasedPremium: false,
  cup: null,
  cupWins: [],
};

/** Merge a loaded (possibly older) meta with the defaults, field by field. */
export function mergeMeta(m: Partial<Meta> | undefined): Meta {
  if (!m) return DEFAULT_META;
  return {
    ...DEFAULT_META,
    ...m,
    profile: { ...DEFAULT_META.profile, ...m.profile },
    league: { ...DEFAULT_META.league, ...m.league },
    settings: { ...DEFAULT_META.settings, ...m.settings, notify: { ...DEFAULT_META.settings.notify, ...m.settings?.notify } },
  };
}

export const LEAGUE_RUNS_PER_DAY = 3;
