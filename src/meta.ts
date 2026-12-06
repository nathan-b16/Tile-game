// Player "meta" state: profile, League standing, trophies, titles, history, settings.
// Kept on the device for now; moves to the account in the cloud once the backend exists
// (see docs/league-system.md and docs/app-screens.md).

export const RANKS = ['Bronze', 'Silver', 'Gold'] as const;
export type Rank = (typeof RANKS)[number];

/** Saves from before the medal ranks used wood names; map them onto Bronze / Silver / Gold. */
const OLD_RANKS: Record<string, Rank> = { Pine: 'Bronze', Oak: 'Bronze', Walnut: 'Silver', Ebony: 'Silver', 'Gold Leaf': 'Gold' };
export function normalizeRank(r: unknown): Rank {
  if (typeof r === 'string') {
    if ((RANKS as readonly string[]).includes(r)) return r as Rank;
    if (OLD_RANKS[r]) return OLD_RANKS[r];
  }
  return RANKS[0];
}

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
    /** When the rank was last changed by hand (old testing switch); the newer change wins in sync. */
    rankSetAt?: number;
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
    /** Background music (src/music.ts). */
    music: boolean;
    /** Play sounds even when the phone's silent switch is on. Off by default: silent means silent. */
    soundOnSilent: boolean;
    /** A different shape on every color, for color-blind players. */
    symbols: boolean;
    notify: { weekStart: boolean; runsReminder: boolean; weekEnding: boolean; results: boolean };
  };
  tutorialDone: boolean;
  /** A (test) Premium purchase was made, so "Restore purchases" can bring it back. */
  purchasedPremium: boolean;
  /**
   * The last "What's new" window seen (CURRENT_NEWS). null = none yet: a save from before the
   * window existed, so it shows once. Fresh installs start with CURRENT_NEWS and never see it.
   */
  newsSeen: string | null;
};

/** Change this (and the text in src/WhatsNew.tsx) to show players who update a new window once. */
// '-2': the Daily line changed (2026-12-06), so the window shows once more on phones that saw it.
export const CURRENT_NEWS = '2026-12-new-boards-2';

export const DEFAULT_META: Meta = {
  profile: { signedIn: false, provider: null, name: null, birthYear: null, renamedAt: null },
  league: { rank: 'Bronze', seenIntro: false },
  trophies: [],
  titles: [],
  title: null,
  history: [],
  settings: {
    haptics: true,
    sound: true,
    music: true,
    soundOnSilent: false,
    symbols: false,
    notify: { weekStart: true, runsReminder: false, weekEnding: true, results: true },
  },
  tutorialDone: false,
  purchasedPremium: false,
  newsSeen: null,
};

/** Merge a loaded (possibly older) meta with the defaults, field by field. */
export function mergeMeta(m: Partial<Meta> | undefined): Meta {
  if (!m) return DEFAULT_META;
  return {
    ...DEFAULT_META,
    ...m,
    profile: { ...DEFAULT_META.profile, ...m.profile },
    league: { ...DEFAULT_META.league, ...m.league, rank: normalizeRank(m.league?.rank) },
    trophies: (m.trophies ?? DEFAULT_META.trophies).map((t) => ({ ...t, rank: normalizeRank(t.rank) })),
    history: (m.history ?? DEFAULT_META.history).map((h) => ({ ...h, rank: normalizeRank(h.rank) })),
    settings: { ...DEFAULT_META.settings, ...m.settings, notify: { ...DEFAULT_META.settings.notify, ...m.settings?.notify } },
  };
}

export { LEAGUE_RUNS_PER_DAY } from './leagueRules';
