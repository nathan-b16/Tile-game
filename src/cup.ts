// Champions' Cup (docs/tournament-plan.md) with SAMPLE players until the League backend exists.
// The 12 best Gold Leaf players play a knockout every two weeks; each match is a deathmatch run
// on the same boards (most boards cleared wins, then the faster total time).
// Pure logic, deterministic per Cup, so the bracket doesn't reshuffle every time it opens.
import { betterRun, RunRecord, tileCount } from './game';
import { cupBoardDef, cupFinalDef } from './levels';
import { sampleDivision, ShelfTrophy, weekInfo } from './leagueData';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** 1 = Round 1, 2 = quarter-finals, 3 = semi-finals, 4 = Final, 5 = 3rd-place match. */
export type CupRound = 1 | 2 | 3 | 4 | 5;
export const ROUND_NAMES: Record<CupRound, string> = { 1: 'Round 1', 2: 'Quarter-finals', 3: 'Semi-finals', 4: 'Final', 5: '3rd-place match' };
export const CUP_SIZE = 12;
/** The top 4 of each Gold Leaf division enter the Cup (decided 2026-11-29); 3 divisions make the 12. */
export const CUP_PER_DIVISION = 4;
/** The winner's reward (decided 2026-11-29). Nobody else gets anything, for now. */
export const CUP_CROWNS = 15;

export type CupPlayer = {
  seed: number;
  name: string;
  banner: string;
  title: string | null;
  trophies: ShelfTrophy[];
  you?: boolean;
  /** Sample players only: how good they are (0–1), which decides their runs. */
  skill: number;
};

/** Your place in a Cup (testing until real qualifying exists), saved in meta. */
export type CupEntry = {
  number: number;
  seed: number;
  /** Your deathmatch run in each round you've played. */
  runs: Partial<Record<CupRound, RunRecord>>;
  /** Testing: all rounds open at once, so the whole Cup can be played through now. */
  test: boolean;
  /** The winner's reward was given (only once). */
  rewarded?: boolean;
};

export type CupMatch = {
  id: string;
  round: CupRound;
  a: CupPlayer | null;
  b: CupPlayer | null;
  /** Each player's run, once it may be shown. */
  ra: RunRecord | null;
  rb: RunRecord | null;
  winner: CupPlayer | null;
  loser: CupPlayer | null;
  /** waiting = players not known yet; open = being played; done = decided. */
  status: 'waiting' | 'open' | 'done';
  /**
   * Decided without a full match (the "defense" rule, decided 2026-11-29):
   * 'bye' = no opponent ever came (neither player of the match before played), so the player goes
   * through when the round's time is up; 'noShow' = the opponent didn't play in time.
   */
  walkover: 'bye' | 'noShow' | null;
  /** Nobody goes through: neither player played in time. */
  empty: boolean;
};

// ---------------------------------------------------------------------------
// Schedule: every second League week (even week numbers) is a Cup week.
// ---------------------------------------------------------------------------

/**
 * Each round's window, after the Cup week starts (Sunday 00:00 UTC). The Final and the 3rd-place
 * match close exactly 1 hour before the Cup is over (decided 2026-11-29), which leaves an hour to
 * settle the results.
 */
export const FINAL_BUFFER_MS = HOUR;
const ROUND_END_MS: Record<CupRound, number> = { 1: 2 * DAY, 2: 4 * DAY, 3: 6 * DAY, 4: 7 * DAY - FINAL_BUFFER_MS, 5: 7 * DAY - FINAL_BUFFER_MS };
const ROUND_START_MS: Record<CupRound, number> = { 1: 0, 2: 2 * DAY, 3: 4 * DAY, 4: 6 * DAY, 5: 6 * DAY };

export function cupInfo(now = Date.now()) {
  const week = weekInfo(now);
  const running = week.number % 2 === 0;
  // The Cup played this week, or the last one if this is a qualifying week.
  const number = running ? week.number / 2 : (week.number - 1) / 2;
  const startsAt = running ? week.startsAt : week.startsAt - 7 * 24 * 60 * 60 * 1000;
  const nextStartsAt = running ? week.startsAt + 14 * DAY : week.endsAt;
  const endsAt = startsAt + 7 * DAY;
  const roundEndsAt = (r: CupRound) => startsAt + ROUND_END_MS[r];
  const roundStartsAt = (r: CupRound) => startsAt + ROUND_START_MS[r];
  return { number, running, startsAt, endsAt, nextStartsAt, roundEndsAt, roundStartsAt };
}

// ---------------------------------------------------------------------------
// Sample players and their runs
// ---------------------------------------------------------------------------

function rng(seed: number) {
  let s = seed % 2147483647 || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}
const hash = (str: string) => [...str].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7) >>> 0;

/** The 12 qualifiers (sample Gold Leaf players), seeded 1–12, with you at your seed if you're in. */
export function cupPlayers(number: number, you: { seed: number; name: string; banner: string; title: string | null; trophies: ShelfTrophy[] } | null): CupPlayer[] {
  const best = sampleDivision(`CUP${number}`, 'Gold Leaf', null).slice(0, CUP_SIZE);
  const r = rng(hash(`cup-skill-${number}`));
  const players: CupPlayer[] = best.map((p, i) => ({
    seed: i + 1,
    name: p.name,
    banner: p.banner,
    title: p.title,
    trophies: p.trophies,
    // Higher seeds are a bit stronger, with plenty of chance for upsets.
    skill: Math.min(1, Math.max(0.05, 0.85 - i * 0.04 + (r() - 0.5) * 0.35)),
  }));
  if (you) players[you.seed - 1] = { seed: you.seed, name: you.name, banner: you.banner, title: you.title, trophies: you.trophies, you: true, skill: 0 };
  return players;
}

/**
 * A sample player's deathmatch run in a round: boards cleared and total time. Played on the same
 * boards as you: they grow every 5 boards (3×3 → 3×4 → 4×4 → 4×5 → 5×5, see CUP_STEPS) and the Final
 * is the 16-hexagon Honeycomb. Bigger boards end runs more often and take longer to rebuild;
 * better players miss less and rebuild faster.
 */
export function sampleRun(number: number, p: CupPlayer, round: CupRound): RunRecord {
  const r = rng(hash(`cup-run-${number}-${p.seed}-${round}`));
  const final = round === 4;
  let rounds = 0;
  let ms = 0;
  for (let n = 1; n <= 80; n++) {
    const tiles = tileCount(final ? cupFinalDef() : cupBoardDef(n));
    // Chance this board ends the run: under 1% on 3×3 for the best players, ~4% on 5×5, about 3 times
    // that for the weakest; the Honeycomb Final (matching edges) is 2.5 times harder than squares.
    const miss = (0.004 + (tiles / 25) ** 2 * 0.09) * (final ? 2.5 : 1) * (1.45 - p.skill) ** 1.5;
    if (r() < miss) break;
    rounds = n;
    ms += Math.round(tiles * (420 + (1 - p.skill) * 380 + r() * 250)); // about 0.4–1 s a tile
  }
  return { rounds, ms };
}

/** A few sample players don't play in time (Round 1 to the semi-finals), so walkovers happen. */
export function sampleNoShow(number: number, p: CupPlayer, round: CupRound) {
  return round <= 3 && rng(hash(`cup-noshow-${number}-${p.seed}-${round}`))() < 0.06;
}

/** Did a sample player already play by `now` (spread over the round's window)? */
function samplePlayedBy(number: number, p: CupPlayer, round: CupRound, start: number, end: number, now: number) {
  if (now >= end) return true;
  if (now < start) return false;
  const at = start + rng(hash(`cup-when-${number}-${p.seed}-${round}`))() * (end - start) * 0.9;
  return now >= at;
}

/** Most boards wins, then the faster time; if both are equal, the higher seed (lower number). */
export function matchWinner(a: CupPlayer, ra: RunRecord, b: CupPlayer, rb: RunRecord) {
  if (betterRun(ra, rb)) return a;
  if (betterRun(rb, ra)) return b;
  return a.seed < b.seed ? a : b;
}

// ---------------------------------------------------------------------------
// The bracket
// ---------------------------------------------------------------------------

/** Round 1 pairs (by seed) and who waits for whom in the quarter-finals. */
const R1: [string, number, number][] = [
  ['r1a', 5, 12],
  ['r1b', 8, 9],
  ['r1c', 6, 11],
  ['r1d', 7, 10],
];
const QF: [string, number, string][] = [
  ['qf1', 1, 'r1b'],
  ['qf2', 4, 'r1a'],
  ['qf3', 3, 'r1c'],
  ['qf4', 2, 'r1d'],
];

export type CupView = {
  number: number;
  running: boolean;
  players: CupPlayer[];
  /** In bracket order: Round 1 (4), quarter-finals (4), semi-finals (2), Final, 3rd-place match. */
  matches: CupMatch[];
  champion: CupPlayer | null;
  /** Your match that's waiting for your run, if any. */
  yourMatch: CupMatch | null;
  /** How far you got (when you're in it). */
  yourResult: 'playing' | 'out' | 'champion' | 'second' | 'third' | 'fourth' | null;
};

/**
 * The bracket as it stands at `now`. Sample players' runs appear as their rounds are played;
 * yours come from `entry`. With `entry.test`, every round is open and the other matches of a round
 * finish as soon as you've played yours, so the whole Cup can be tried in one sitting.
 */
export function cupView(entry: CupEntry | null, you: { name: string; banner: string; title: string | null; trophies: ShelfTrophy[] }, now = Date.now(), opts: { noShow?: (seed: number, round: CupRound) => boolean } = {}): CupView {
  const info = cupInfo(now);
  const testing = !!entry?.test;
  const number = entry && (testing || entry.number === info.number) ? entry.number : info.number;
  const inIt = !!entry && entry.number === number;
  const running = testing || info.running;
  const players = cupPlayers(number, inIt ? { seed: entry!.seed, ...you } : null);
  const bySeed = (s: number) => players[s - 1];

  // When a round's matches are settled. Normally at the round's deadline. When testing, as soon as
  // you've played your match of that round, or right away when you have no match to play in it.
  let out = false; // you're out of the Cup
  /** Testing: rounds where your run is still due (set just before each round is made). */
  const youDue = new Set<CupRound>();
  const roundOver = (r: CupRound) => {
    if (!running) return true;
    if (!testing) return now >= info.roundEndsAt(r);
    return !youDue.has(r);
  };
  const roundOpen = (r: CupRound) => !running || testing || now >= info.roundStartsAt(r);

  /** A player's run, or null if they haven't played (yet). A missed deadline stays null: a no-show. */
  const runOf = (p: CupPlayer, r: CupRound): RunRecord | null => {
    if (p.you) return entry?.runs[r] ?? null;
    if (opts.noShow ? opts.noShow(p.seed, r) : sampleNoShow(number, p, r)) return null;
    if (roundOver(r)) return sampleRun(number, p, r);
    if (testing) return null;
    return samplePlayedBy(number, p, r, info.roundStartsAt(r), info.roundEndsAt(r), now) ? sampleRun(number, p, r) : null;
  };
  const youIn = (m: CupMatch) => !!(m.a?.you || m.b?.you);

  /** A slot of a match: the player, or `gone` when nobody will come (the match before had no winner/loser). */
  type Slot = { p: CupPlayer | null; gone: boolean };
  const winnerOf = (m: CupMatch): Slot => ({ p: m.winner, gone: m.status === 'done' && !m.winner });
  const loserOf = (m: CupMatch): Slot => ({ p: m.loser, gone: m.status === 'done' && !m.loser });
  const seeded = (seed: number): Slot => ({ p: bySeed(seed), gone: false });

  const made: Record<string, CupMatch> = {};
  const make = (id: string, round: CupRound, sa: Slot, sb: Slot) => {
    const a = sa.p;
    const b = sb.p;
    const m: CupMatch = { id, round, a, b, ra: null, rb: null, winner: null, loser: null, status: 'waiting', walkover: null, empty: false };
    made[id] = m;
    const over = roundOver(round);
    const decide = (winner: CupPlayer | null, loser: CupPlayer | null, walkover: CupMatch['walkover'] = null) => {
      Object.assign(m, { winner, loser, walkover, status: 'done', empty: !winner });
      // Out of the Cup: lost before the semi-finals, or no way on (a semi-final nobody played).
      if (round <= 3 && youIn(m) && !winner?.you && !(round === 3 && loser?.you)) out = true;
    };
    if (!roundOpen(round)) return m;
    if (a && b) {
      m.status = 'open';
      m.ra = runOf(a, round);
      m.rb = runOf(b, round);
      if (m.ra && m.rb && (over || a.you || b.you)) {
        const w = matchWinner(a, m.ra, b, m.rb);
        decide(w, w === a ? b : a);
      } else if (over) {
        // Time's up: whoever played goes through; if neither did, nobody does.
        if (m.ra) decide(a, b, 'noShow');
        else if (m.rb) decide(b, a, 'noShow');
        else decide(null, null);
      }
      // Your opponent's run stays hidden until you've played yours.
      const settled = (m.status as CupMatch['status']) === 'done';
      if (a.you && !entry?.runs[round] && !settled) m.rb = null;
      if (b.you && !entry?.runs[round] && !settled) m.ra = null;
    } else if ((a && sb.gone) || (b && sa.gone)) {
      // No opponent is coming: the player goes through on their own when the round's time is up
      // (when testing, right away).
      const p = (a ?? b)!;
      m.status = 'open';
      m.walkover = 'bye'; // shown while waiting: no opponent is coming
      if (over || (testing && p.you)) decide(p, null, 'bye');
    } else if (sa.gone && sb.gone) {
      decide(null, null);
    }
    return m;
  };

  /** Make one round's matches; first note whether your run is due in it (you vs a real opponent). */
  const round = (r: CupRound, list: [string, Slot, Slot][]) => {
    if (inIt && !entry!.runs[r] && list.some(([, x, y]) => (x.p?.you && y.p) || (y.p?.you && x.p))) youDue.add(r);
    return list.map(([id, x, y]) => make(id, r, x, y));
  };
  const r1 = round(1, R1.map(([id, s1, s2]) => [id, seeded(s1), seeded(s2)]));
  const qf = round(2, QF.map(([id, seed, from]) => [id, seeded(seed), winnerOf(made[from])]));
  const sf = round(3, [
    ['sf1', winnerOf(made.qf1), winnerOf(made.qf2)],
    ['sf2', winnerOf(made.qf3), winnerOf(made.qf4)],
  ]);
  const [final] = round(4, [['final', winnerOf(made.sf1), winnerOf(made.sf2)]]);
  const [third] = round(5, [['third', loserOf(made.sf1), loserOf(made.sf2)]]);
  const matches = [...r1, ...qf, ...sf, final, third];

  // Your match that waits for your run (not a bye: with no opponent you go through on your own).
  const yourMatch = inIt ? (matches.find((m) => m.status === 'open' && youIn(m) && m.a && m.b && !entry!.runs[m.round]) ?? null) : null;
  let yourResult: CupView['yourResult'] = null;
  if (inIt) {
    if (final.winner?.you) yourResult = 'champion';
    else if (final.loser?.you) yourResult = 'second';
    else if (third.winner?.you) yourResult = 'third';
    else if (third.loser?.you) yourResult = 'fourth';
    else if (out) yourResult = 'out';
    else yourResult = 'playing';
  }
  return { number, running, players, matches, champion: final.winner, yourMatch, yourResult };
}

/** Which deathmatch mode a round uses: the Final is on the 16-hexagon Honeycomb. */
export const cupMode = (round: CupRound) => (round === 4 ? 'cupFinal' : 'cup') as 'cup' | 'cupFinal';
