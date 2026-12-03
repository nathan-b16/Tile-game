// The player's account on the backend: guest sign-in, email sign-in, profile, cloud save,
// entitlements (Premium / Premium Plus) and server gifts. See docs/accounts-and-payments-plan.md.
import type { RealtimeChannel, Session } from '@supabase/supabase-js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { callFunction, errorText, supabase } from './backend';
import { utcDayString } from './daily';
import type { LevelDef, Round } from './game';
import { normalizeSave, Save } from './storage';

/**
 * The streak to show today. A streak is still alive if the last Daily was yesterday or today,
 * or if the shields held can cover the missed days (they're used when the next Daily is played).
 */
export function liveStreak(s: Streak | null, today = utcDayString()) {
  if (!s || !s.last_day) return { days: 0, shieldsNeeded: 0, playedToday: false };
  const gap = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${s.last_day}T00:00:00Z`)) / 86400000);
  if (gap <= 1) return { days: s.current, shieldsNeeded: 0, playedToday: gap === 0 };
  const missed = gap - 1;
  return missed <= s.shields ? { days: s.current, shieldsNeeded: missed, playedToday: false } : { days: 0, shieldsNeeded: 0, playedToday: false };
}

export type Entitlements = {
  premium: boolean;
  premium_lifetime: boolean;
  plus_active: boolean;
  plus_expires_at: string | null;
  plus_will_renew: boolean;
  plus_in_grace: boolean;
  plus_store: string | null;
  /** plus_monthly or plus_yearly */
  plus_product: string | null;
};

/** Days in a row the player finished the Daily puzzle (server row; see daily migration). */
export type Streak = { current: number; best: number; last_day: string | null; shields: number };
export type DailyResult = { correct: number; total: number; ms: number; stars: number };
/** Today's board from the server (the clock starts the first time it's opened). */
export type DailyBoard = { day: string; def: LevelDef; round: Round; startedAt: string; result: DailyResult | null };
export type DailySubmit = DailyResult & {
  day: string;
  results: boolean[];
  streak: { current: number; best: number; shields: number; shieldsUsed: number; reward: number };
  /** Today's players so far (including you) and how many of them solved it (all tiles right). */
  players: number;
  solved: number;
};
/** Server gifts the app adds to the wallet: monthly Premium Plus gift, streak reward… */
export type Gift = { source: string; stars: number; crowns: number };

export type AccountState = {
  /** Backend configured and a session (guest or real) is ready. */
  connected: boolean;
  userId: string | null;
  isGuest: boolean;
  email: string | null;
  provider: 'apple' | 'google' | 'email' | null;
  displayName: string | null;
  nameChangedAt: number | null;
  ent: Entitlements | null;
  streak: Streak | null;
  /** Today's Daily puzzle result (UTC day), once played. */
  dailyToday: DailyResult | null;
};

export type Product = 'premium_lifetime' | 'plus_monthly' | 'plus_yearly';
/** 'upgrade' = this guest account gets the email; 'signin' = the email already has an account. */
export type CodeMode = 'upgrade' | 'signin';

const OFFLINE: AccountState = {
  connected: false,
  userId: null,
  isGuest: true,
  email: null,
  provider: null,
  displayName: null,
  nameChangedAt: null,
  ent: null,
  streak: null,
  dailyToday: null,
};

const ENT_COLUMNS = 'premium,premium_lifetime,plus_active,plus_expires_at,plus_will_renew,plus_in_grace,plus_store,plus_product';

/**
 * Keeps the account in sync. `onGift` is called with the stars/crowns the server gave (monthly
 * Premium Plus gift, Daily streak reward) once they've been claimed, so the app can add them to
 * the wallet.
 */
export function useAccount(onGift: (gifts: Gift[]) => void) {
  const [state, setState] = useState<AccountState>(OFFLINE);
  /** Signing in to an existing account from a guest: the guest's one-time merge token. */
  const mergeToken = useRef<string | null>(null);
  const giftRef = useRef(onGift);
  useEffect(() => {
    giftRef.current = onGift;
  }, [onGift]);

  const claimGifts = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase.rpc('claim_grants');
    const rows = ((data ?? []) as Gift[]).filter((r) => r.stars || r.crowns);
    if (rows.length) giftRef.current(rows);
  }, []);

  const loadAll = useCallback(
    async (session: Session) => {
      if (!supabase) return;
      const u = session.user;
      const [{ data: profile }, { data: ent }, { data: streak }, { data: dailyToday }] = await Promise.all([
        supabase.from('profiles').select('display_name,name_changed_at').eq('id', u.id).maybeSingle(),
        supabase.from('entitlements').select(ENT_COLUMNS).eq('user_id', u.id).maybeSingle(),
        supabase.from('streaks').select('current,best,last_day,shields').eq('user_id', u.id).maybeSingle(),
        supabase.from('daily_results').select('correct,total,ms,stars').eq('user_id', u.id).eq('day', utcDayString()).maybeSingle(),
      ]);
      const providers = (u.app_metadata?.providers as string[] | undefined) ?? [];
      setState({
        connected: true,
        userId: u.id,
        isGuest: !!u.is_anonymous,
        email: u.email || null,
        provider: providers.includes('apple') ? 'apple' : providers.includes('google') ? 'google' : u.email ? 'email' : null,
        displayName: profile?.display_name ?? null,
        nameChangedAt: profile?.name_changed_at ? Date.parse(profile.name_changed_at) : null,
        ent: (ent as Entitlements | null) ?? null,
        streak: (streak as Streak | null) ?? null,
        dailyToday: (dailyToday as DailyResult | null) ?? null,
      });
      claimGifts();
      // Today's check-in (once a day on the server), for the tester grid. Never blocks the app.
      supabase.rpc('check_in').then(({ error }) => error && console.warn('Check-in failed:', error.message));
    },
    [claimGifts],
  );

  /**
   * Reload the account from the server. The session stored on the phone can be out of date
   * (e.g. still "guest" after the email was confirmed), so ask the server for a fresh one.
   */
  const refresh = useCallback(async () => {
    if (!supabase) return null;
    const { data: fresh } = await supabase.auth.refreshSession();
    const session = fresh.session ?? (await supabase.auth.getSession()).data.session;
    if (session) await loadAll(session);
    return session;
  }, [loadAll]);

  // Session: reuse the saved one, or create a guest account silently on first launch.
  useEffect(() => {
    if (!supabase) return;
    const sb = supabase;
    let alive = true;
    let ok = false;
    let busy = false;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // One attempt to get online. If the network wasn't ready at launch (Wi-Fi still waking up, a
    // slow connection, a server hiccup), keep trying: after 3 s, 10 s, 30 s, then every minute,
    // and right away whenever the player comes back to the app.
    const connect = async () => {
      if (!alive || ok || busy) return;
      busy = true;
      clearTimeout(timer);
      try {
        const { data } = await sb.auth.getSession();
        if (!data.session) {
          const { error } = await sb.auth.signInAnonymously();
          if (error) throw error;
        } else {
          // A saved session may be old: make sure the server still accepts it.
          const { data: fresh } = await sb.auth.refreshSession();
          const session = fresh.session ?? data.session;
          const { error } = await sb.from('profiles').select('id').eq('id', session.user.id).maybeSingle();
          if (error) throw error;
          if (alive) await loadAll(session);
        }
        ok = true;
      } catch (e) {
        console.warn('Not online yet:', e instanceof Error ? e.message : e);
        if (alive) timer = setTimeout(connect, [3000, 10000, 30000][tries++] ?? 60000);
      } finally {
        busy = false;
      }
    };
    connect();
    const app = AppState.addEventListener('change', (st) => st === 'active' && connect());
    const { data: sub } = sb.auth.onAuthStateChange((event, session) => {
      if (!alive) return;
      if (session) {
        ok = true;
        setTimeout(() => loadAll(session), 0); // don't call Supabase inside the callback
      } else if (event === 'SIGNED_OUT') {
        ok = false;
        setState(OFFLINE);
        // Signing out starts a new guest; if that fails, the retry loop takes over.
        clearTimeout(timer);
        tries = 0;
        timer = setTimeout(connect, 3000);
      }
    });
    return () => {
      alive = false;
      clearTimeout(timer);
      app.remove();
      sub.subscription.unsubscribe();
    };
  }, [loadAll]);

  // Live updates: a purchase anywhere (this phone, another phone, the website) unlocks here.
  useEffect(() => {
    if (!supabase || !state.userId) return;
    const sb = supabase;
    const uid = state.userId;
    const channel: RealtimeChannel = sb
      .channel(`account-${uid}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'entitlements', filter: `user_id=eq.${uid}` }, (msg) => {
        const row = msg.new as Entitlements;
        setState((s) => (s.userId === uid ? { ...s, ent: row } : s));
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'streaks', filter: `user_id=eq.${uid}` }, (msg) => {
        const row = msg.new as Streak;
        setState((s) => (s.userId === uid ? { ...s, streak: row } : s));
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'grants', filter: `user_id=eq.${uid}` }, () => {
        claimGifts();
      })
      .subscribe();
    // Back in the app: catch anything missed while it was in the background.
    const app = AppState.addEventListener('change', (st) => st === 'active' && refresh());
    return () => {
      sb.removeChannel(channel);
      app.remove();
    };
  }, [state.userId, claimGifts, refresh]);

  // ---- Actions ----
  async function sendCode(email: string): Promise<CodeMode> {
    if (!supabase) throw new Error('Offline');
    const { data } = await supabase.auth.getUser();
    if (data.user?.is_anonymous) {
      // Upgrade this guest account in place, so everything on it carries over.
      const { error } = await supabase.auth.updateUser({ email });
      if (!error) return 'upgrade';
      if (error.code !== 'email_exists') throw new Error(errorText(error));
    }
    // The email already has an account: sign in to it. While still the guest, get a one-time
    // token so the guest's server data (purchases, Daily results, streak) can follow afterwards.
    if (data.user?.is_anonymous) {
      const { data: token } = await supabase.rpc('start_guest_merge');
      mergeToken.current = (token as string | null) ?? null;
    }
    const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
    if (error) throw new Error(errorText(error));
    return 'signin';
  }

  /** Returns true when the account still needs a name and birth year. */
  async function verifyCode(email: string, code: string, mode: CodeMode): Promise<boolean> {
    if (!supabase) throw new Error('Offline');
    const { data, error } = await supabase.auth.verifyOtp({ email, token: code, type: mode === 'upgrade' ? 'email_change' : 'email' });
    if (error || !data.session) throw new Error(errorText(error ?? 'Sign-in failed'));
    // Signed in to an existing account: bring the guest's server data into it.
    if (mode === 'signin' && mergeToken.current) {
      const { error: mergeError } = await supabase.rpc('finish_guest_merge', { p_token: mergeToken.current });
      if (mergeError) console.warn('Guest merge failed:', mergeError.message);
      mergeToken.current = null;
    }
    // A fresh session, so the app (and the server's checks) see the account as no longer a guest.
    const session = (await refresh()) ?? data.session;
    const { data: profile } = await supabase.from('profiles').select('display_name').eq('id', session.user.id).maybeSingle();
    return !profile?.display_name;
  }

  /**
   * After a code was sent: has the email been confirmed some other way (e.g. by tapping the link
   * in the email)? 'guest' = not yet, 'needsProfile' = confirmed but no name yet, 'done' = signed in.
   */
  async function checkSignedIn(): Promise<'guest' | 'needsProfile' | 'done'> {
    if (!supabase) throw new Error('Offline');
    const session = await refresh();
    if (!session || session.user.is_anonymous) return 'guest';
    const { data: profile } = await supabase.from('profiles').select('display_name').eq('id', session.user.id).maybeSingle();
    return profile?.display_name ? 'done' : 'needsProfile';
  }

  async function completeProfile(name: string, birthYear: number) {
    if (!supabase) throw new Error('Offline');
    const { error } = await supabase.rpc('complete_profile', { p_name: name, p_birth_year: birthYear });
    if (error) throw new Error(errorText(error));
    await refresh();
  }

  async function rename(name: string) {
    if (!supabase) throw new Error('Offline');
    const { error } = await supabase.rpc('set_display_name', { p_name: name });
    if (error) throw new Error(errorText(error));
    await refresh();
  }

  /** What other players see next to your name: title and banner (profiles table). */
  async function setLook(title: string | null, banner: string) {
    if (!supabase || !state.userId) return;
    await supabase.rpc('set_look', { p_title: title, p_banner: banner });
  }

  /** Sign out; this phone goes back to a fresh guest account. */
  async function signOut() {
    if (!supabase) return;
    await supabase.auth.signOut();
    await supabase.auth.signInAnonymously();
  }

  async function deleteAccount() {
    if (!supabase) return;
    const { error } = await supabase.rpc('delete_my_account');
    if (error) throw new Error(errorText(error));
    await supabase.auth.signOut();
    await supabase.auth.signInAnonymously();
  }

  /** TEST ONLY until RevenueCat is connected: the server pretends a store purchase happened. */
  async function testPurchase(product: Product, type?: string, refund?: boolean) {
    await callFunction('test-purchase', { product, type, refund });
    await refresh();
  }

  // ---- Daily puzzle (docs/roadmap-features-and-engineering.md, A1) ----

  /** Today's board. Opening it starts the server's clock (one scored try per day). */
  async function getDaily(): Promise<DailyBoard> {
    if (!supabase) throw new Error('The Daily puzzle needs the internet.');
    return callFunction<DailyBoard>('daily', { action: 'get' });
  }

  /** Send the finished board; the server checks it and updates the streak. */
  async function submitDaily(turns: number[], buildMs: number): Promise<DailySubmit> {
    const r = await callFunction<DailySubmit>('daily', { action: 'submit', turns, buildMs });
    setState((s) => ({
      ...s,
      dailyToday: { correct: r.correct, total: r.total, ms: r.ms, stars: r.stars },
      streak: { current: r.streak.current, best: r.streak.best, shields: r.streak.shields, last_day: r.day },
    }));
    claimGifts(); // a 7-day streak reward arrives as a gift
    return r;
  }

  /** Buy a streak shield (the app takes the stars). At most 2. */
  async function buyShield(): Promise<number> {
    if (!supabase) throw new Error('Connect to the internet to buy shields.');
    const { data, error } = await supabase.rpc('buy_shield');
    if (error) throw new Error(errorText(error));
    const n = data as number;
    setState((s) => ({ ...s, streak: s.streak ? { ...s.streak, shields: n } : { current: 0, best: 0, last_day: null, shields: n } }));
    return n;
  }

  async function downloadSave(): Promise<Save | null> {
    if (!supabase || !state.userId) return null;
    const { data } = await supabase.from('game_saves').select('data').eq('user_id', state.userId).maybeSingle();
    return data ? normalizeSave(data.data) : null;
  }

  async function uploadSave(save: Save) {
    if (!supabase || !state.userId) return;
    await supabase.from('game_saves').upsert({ user_id: state.userId, data: save, updated_at: new Date().toISOString() });
  }

  return { ...state, getDaily, submitDaily, buyShield, sendCode, verifyCode, checkSignedIn, completeProfile, rename, setLook, signOut, deleteAccount, testPurchase, downloadSave, uploadSave, refresh };
}

export type Account = ReturnType<typeof useAccount>;

/** One line about the player's plan, for Settings and the Me tab. */
export function planText(ent: Entitlements | null, premiumLocal: boolean) {
  if (ent?.plus_active) {
    const date = ent.plus_expires_at ? new Date(ent.plus_expires_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }) : '';
    const name = ent.plus_product === 'plus_yearly' ? 'Premium Plus (yearly)' : 'Premium Plus';
    if (ent.plus_in_grace) return `${name}: payment problem, please update your card`;
    return ent.plus_will_renew ? `${name}: renews on ${date}` : `${name}: ends on ${date}`;
  }
  if (ent?.premium_lifetime) return 'Premium: yours forever';
  if (premiumLocal) return 'Premium (testing switch)';
  return 'Free';
}
