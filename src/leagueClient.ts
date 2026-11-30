// The weekly League on the server (docs/league-backend-plan.md): the board, League Runs, the Hall
// of Fame and weekly results. Runs go through the Edge Function `league`, which makes and checks
// every board; the board and results are read with database functions.
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { errorText, supabase } from './backend';
import type { LevelDef, Round } from './game';
import type { Rank } from './meta';

export type ShelfTrophy = { place: 1 | 2 | 3; week: number; cup?: boolean };

export type Standing = {
  name: string;
  title: string | null;
  /** Their profile banner (BannerId), shown on their player card. */
  banner: string;
  rounds: number;
  ms: number;
  you: boolean;
  /** League weeks played. */
  weeks: number;
  /** Weekly trophies won, oldest first. */
  trophies: ShelfTrophy[];
};

export type Podium = { name: string; place: 1 | 2 | 3; rounds: number; ms: number; title: string | null; banner: string; you: boolean };

export type LeagueBoard = {
  week: { id: string; number: number; season: number; startsAt: string; endsAt: string; status: 'open' | 'closing' | 'closed' };
  rank: Rank;
  /** Played a run this week (so the division is yours). Before that it's the division you'd join. */
  joined: boolean;
  division: { id: number; number: number; rank: Rank; size: number } | null;
  runsUsed: number;
  members: Standing[];
  /** Last week's top 3 of your division (or of the first division of your rank). */
  podium: Podium[];
};

export type HallEntry = { week: number; division: number; name: string; rounds: number; ms: number; you: boolean };

/** A closed week (or season) the player hasn't seen yet. */
export type LeagueResult = {
  id: number;
  kind: 'week' | 'season';
  week: number;
  season: number;
  place: number | null;
  size: number | null;
  rankBefore: Rank;
  rankAfter: Rank;
  outcome: 'up' | 'stay' | 'down' | null;
  rounds: number | null;
  ms: number | null;
  crowns: number;
  trophy: 1 | 2 | 3 | null;
  title: string | null;
  top3: { name: string; you: boolean }[];
};

export type LeagueRound = { n: number; def: LevelDef; round: Round };
export type LeagueStart = LeagueRound & { attempt: string; runsUsed: number };
export type LeagueSubmit = {
  correct: boolean;
  /** Impossibly fast: not counted, and the run ends. */
  rejected: boolean;
  rounds: number;
  totalMs: number;
  finished: boolean;
  best: { rounds: number; ms: number };
  results: boolean[];
};

/** Call the `league` Edge Function; its own error message ("No League Runs left today…") wins. */
async function invoke<T>(body: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new Error('The League needs the internet.');
  const { data, error } = await supabase.functions.invoke('league', { body });
  if (error) {
    const ctx = (error as { context?: { json?: () => Promise<{ error?: string }> } }).context;
    const message = typeof ctx?.json === 'function' ? await ctx.json().then((j) => j?.error).catch(() => null) : null;
    throw new Error(message || errorText(error));
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
}

export const leagueStart = (version?: string) => invoke<LeagueStart>({ action: 'start', version });
export const leagueRound = (attempt: string, round: number) => invoke<LeagueRound>({ action: 'round', attempt, round });
export const leagueSubmit = (attempt: string, round: number, turns: number[], ms: number) =>
  invoke<LeagueSubmit>({ action: 'submit', attempt, round, turns, ms });
export const leagueAbandon = (attempt: string) => invoke<{ ok: boolean }>({ action: 'abandon', attempt }).catch(() => null);

/** Weekly and season results not shown yet, oldest first. */
export async function leagueResults(): Promise<LeagueResult[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.rpc('league_my_results');
  if (error) return [];
  return (data ?? []) as LeagueResult[];
}

export async function markResultsSeen(ids: number[]) {
  if (!supabase || ids.length === 0) return;
  await supabase.rpc('league_results_seen', { p_ids: ids });
}

/**
 * The League tab's data for the signed-in player (guests can watch too): this week's board,
 * the Hall of Fame. Live: refreshes when someone in your division clears a round, and when the
 * app comes back to the front.
 */
export function useLeague(userId: string | null) {
  const [data, setData] = useState<{ uid: string; board: LeagueBoard | null; hall: HallEntry[]; error: string | null } | null>(null);

  const refresh = useCallback(async () => {
    if (!supabase || !userId) return;
    const [b, h] = await Promise.all([supabase.rpc('league_board'), supabase.rpc('league_hall_of_fame', { p_limit: 20 })]);
    setData((prev) => ({
      uid: userId,
      board: b.error ? (prev?.uid === userId ? prev.board : null) : (b.data as LeagueBoard),
      hall: h.error ? (prev?.uid === userId ? prev.hall : []) : ((h.data ?? []) as HallEntry[]),
      error: b.error ? errorText(b.error) : null,
    }));
  }, [userId]);

  // Load when the player (account) changes.
  useEffect(() => {
    const t = setTimeout(refresh, 0);
    return () => clearTimeout(t);
  }, [refresh]);

  // Live standings: someone in your division cleared a round.
  const current = data?.uid === userId ? data : null;
  const divisionId = current?.board?.division?.id;
  useEffect(() => {
    if (!supabase || !divisionId) return;
    const sb = supabase;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const channel = sb
      .channel(`division-${divisionId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'division_members', filter: `division_id=eq.${divisionId}` }, () => {
        clearTimeout(timer);
        timer = setTimeout(refresh, 600);
      })
      .subscribe();
    return () => {
      clearTimeout(timer);
      sb.removeChannel(channel);
    };
  }, [divisionId, refresh]);

  // Back in the app: runs reset at midnight UTC and weeks close on Sunday.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => sub.remove();
  }, [refresh]);

  return { board: current?.board ?? null, hall: current?.hall ?? [], error: current?.error ?? null, loaded: !!current, refresh };
}

export type LeagueData = ReturnType<typeof useLeague>;
