// League week timing and SAMPLE data. The sample players stand in for real divisions until the
// backend exists (docs/league-system.md). Everything here is deterministic per week, so the board
// doesn't reshuffle every time it opens.
import { BANNER_SCENES } from './banners';
import { formatTime, RunRecord } from './game';
import { Rank, RANKS } from './meta';

const DAY = 24 * 60 * 60 * 1000;
/** Week 1 started Sunday 2026-01-04 00:00 UTC. Weeks run Sunday 00:00 → Saturday 23:59:59 UTC. */
const EPOCH = Date.UTC(2026, 0, 4);

export function weekInfo(now = Date.now()) {
  const n = Math.floor((now - EPOCH) / (7 * DAY));
  const startsAt = EPOCH + n * 7 * DAY;
  const endsAt = startsAt + 7 * DAY;
  return { number: n + 1, id: `W${n + 1}`, startsAt, endsAt };
}

/** UTC day key, for the 3 League Runs a day. */
export const utcDay = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);

/** "Ends in 2 days 5 hours" / "Ends in 3 hours 12 minutes". */
export function endsInText(endsAt: number, now = Date.now()) {
  const ms = Math.max(0, endsAt - now);
  const d = Math.floor(ms / DAY);
  const h = Math.floor((ms % DAY) / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
  if (d > 0) return `Ends in ${plural(d, 'day')} ${plural(h, 'hour')}`;
  if (h > 0) return `Ends in ${plural(h, 'hour')} ${plural(m, 'minute')}`;
  return `Ends in ${plural(m, 'minute')}`;
}

export type Standing = {
  name: string;
  rank: Rank;
  title: string | null;
  rounds: number;
  ms: number;
  /** Weekly trophies won, oldest first. */
  trophies: ShelfTrophy[];
  weeks: number;
  /** Their profile banner (BannerId), shown on their player card. */
  banner: string;
  you?: boolean;
};

/** Sample players: about two in three show a banner, picked from their name. */
function sampleBanner(name: string) {
  const h = hash(name + 'banner');
  return h % 3 === 0 ? 'none' : BANNER_SCENES[h % BANNER_SCENES.length].id;
}

export type ShelfTrophy = { place: 1 | 2 | 3; week: number; cup?: boolean };

const FIRST = ['Oak', 'Maple', 'Pine', 'Cedar', 'Birch', 'Willow', 'Hazel', 'Elm', 'Ash', 'Alder', 'Rowan', 'Teak', 'Cherry', 'Walnut', 'Juniper', 'Aspen'];
const SECOND = ['Fox', 'Twirl', 'Bee', 'Tile', 'Owl', 'Spin', 'Wren', 'Badger', 'Cub', 'Pip', 'Moss', 'Acorn', 'Finch', 'Otter', 'Knot', 'Sprout'];

function rng(seed: number) {
  let s = seed % 2147483647 || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}
const hash = (str: string) => [...str].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7) >>> 0;

/** A suggested wooden display name, e.g. "OakFox42". */
export function suggestName(seed = Date.now()) {
  const r = rng(seed);
  return `${FIRST[Math.floor(r() * FIRST.length)]}${SECOND[Math.floor(r() * SECOND.length)]}${Math.floor(r() * 90) + 10}`;
}

export const DIVISION_SIZE = 30;
export const PROMOTE = 5;
export const RELEGATE = 5;

/** More rounds first; same rounds → faster total time first. */
export const byScore = (a: { rounds: number; ms: number }, b: { rounds: number; ms: number }) =>
  b.rounds - a.rounds || a.ms - b.ms;

/**
 * This week's division: 29 sample players + you (if you've played a run this week).
 * Sample scores grow a little as the week goes on, so the board feels alive.
 */
export function sampleDivision(weekId: string, rank: Rank, you: { name: string; title: string | null; best: RunRecord; trophies: ShelfTrophy[]; weeks: number; banner?: string } | null, now = Date.now()) {
  const r = rng(hash(weekId + rank));
  const { startsAt } = weekInfo(now);
  const progress = Math.min(1, Math.max(0.15, (now - startsAt) / (7 * DAY)));
  const level = RANKS.indexOf(rank);
  const used = new Set<string>();
  const players: Standing[] = [];
  while (players.length < DIVISION_SIZE - 1) {
    const name = `${FIRST[Math.floor(r() * FIRST.length)]}${SECOND[Math.floor(r() * SECOND.length)]}${Math.floor(r() * 90) + 10}`;
    if (used.has(name)) continue;
    used.add(name);
    const skill = r();
    const rounds = Math.max(1, Math.round((3 + level * 2 + skill * 9) * (0.55 + 0.45 * progress)));
    const title = r() > 0.85 ? `Week ${Math.max(1, Math.floor(r() * 40) + 1)} Champion` : null;
    const ms = Math.round(rounds * (3200 + r() * 5200));
    const weeks = 1 + Math.floor(r() * 30);
    // A few trophies from past weeks; fewer than the weeks played.
    const count = Math.min(weeks - 1, Math.floor(r() * 6));
    const trophies: ShelfTrophy[] = Array.from({ length: count }, (_, i) => ({
      place: (1 + Math.floor(r() * 3)) as 1 | 2 | 3,
      week: Math.max(1, Math.round(((i + 1) / (count + 1)) * weeks)),
    }));
    // Some long-time Gold Leaf players have won a Champions' Cup (own random stream, so the rest of
    // the sample stays the same).
    if (level === RANKS.length - 1 && weeks > 6 && rng(hash(`cupwin-${name}`))() < 0.18) {
      trophies.push({ place: 1, week: Math.max(1, Math.floor(weeks / 2)), cup: true });
    }
    players.push({ name, rank, title, rounds, ms, trophies, weeks, banner: sampleBanner(name) });
  }
  if (you && you.best.rounds > 0) {
    players.push({ name: you.name, rank, title: you.title, rounds: you.best.rounds, ms: you.best.ms, trophies: you.trophies, weeks: you.weeks, banner: you.banner ?? 'none', you: true });
  }
  return players.sort(byScore);
}

/** Last week's top 3 in a division (sample). */
export function lastWeekPodium(weekNumber: number, rank: Rank) {
  const prev = sampleDivision(`W${weekNumber - 1}`, rank, null, weekInfo().startsAt - 1);
  return prev.slice(0, 3);
}

/** Hall of Fame: past weeks' Gold Leaf winners (sample). */
export function hallOfFame(weekNumber: number, count = 8) {
  return Array.from({ length: Math.min(count, weekNumber - 1) }, (_, i) => {
    const w = weekNumber - 1 - i;
    const top = sampleDivision(`W${w}`, 'Gold Leaf', null, weekInfo().startsAt - 1)[0];
    return { week: w, name: top.name, rounds: top.rounds, ms: top.ms };
  });
}

export const scoreText = (s: { rounds: number; ms: number }) => (s.rounds ? `R${s.rounds}  ${formatTime(s.ms)}` : '—');
