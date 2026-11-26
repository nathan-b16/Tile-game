// The player's account on the backend: guest sign-in, email sign-in, profile, cloud save,
// entitlements (Premium / Premium Plus) and server gifts. See docs/accounts-and-payments-plan.md.
import type { RealtimeChannel, Session } from '@supabase/supabase-js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { errorText, supabase } from './backend';
import { normalizeSave, Save } from './storage';

export type Entitlements = {
  premium: boolean;
  premium_lifetime: boolean;
  plus_active: boolean;
  plus_expires_at: string | null;
  plus_will_renew: boolean;
  plus_in_grace: boolean;
  plus_store: string | null;
};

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
};

export type Product = 'premium_lifetime' | 'plus_monthly';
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
};

const ENT_COLUMNS = 'premium,premium_lifetime,plus_active,plus_expires_at,plus_will_renew,plus_in_grace,plus_store';

/**
 * Keeps the account in sync. `onGift` is called with stars/crowns the server gave (monthly
 * Premium Plus gift) once they've been claimed, so the app can add them to the wallet.
 */
export function useAccount(onGift: (stars: number, crowns: number) => void) {
  const [state, setState] = useState<AccountState>(OFFLINE);
  const giftRef = useRef(onGift);
  useEffect(() => {
    giftRef.current = onGift;
  }, [onGift]);

  const claimGifts = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase.rpc('claim_grants');
    const rows = (data ?? []) as { stars: number; crowns: number }[];
    const stars = rows.reduce((s, r) => s + r.stars, 0);
    const crowns = rows.reduce((s, r) => s + r.crowns, 0);
    if (stars || crowns) giftRef.current(stars, crowns);
  }, []);

  const loadAll = useCallback(
    async (session: Session) => {
      if (!supabase) return;
      const u = session.user;
      const [{ data: profile }, { data: ent }] = await Promise.all([
        supabase.from('profiles').select('display_name,name_changed_at').eq('id', u.id).maybeSingle(),
        supabase.from('entitlements').select(ENT_COLUMNS).eq('user_id', u.id).maybeSingle(),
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
      });
      claimGifts();
    },
    [claimGifts],
  );

  const refresh = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase.auth.getSession();
    if (data.session) await loadAll(data.session);
  }, [loadAll]);

  // Session: reuse the saved one, or create a guest account silently on first launch.
  useEffect(() => {
    if (!supabase) return;
    const sb = supabase;
    let alive = true;
    (async () => {
      const { data } = await sb.auth.getSession();
      if (!data.session) {
        const { error } = await sb.auth.signInAnonymously();
        if (error) console.warn('Guest sign-in failed:', error.message);
      } else if (alive) {
        await loadAll(data.session);
      }
    })();
    const { data: sub } = sb.auth.onAuthStateChange((event, session) => {
      if (!alive) return;
      if (session) setTimeout(() => loadAll(session), 0); // don't call Supabase inside the callback
      else if (event === 'SIGNED_OUT') setState(OFFLINE);
    });
    return () => {
      alive = false;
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
    // The email already has an account: sign in to it (this phone's progress is merged in).
    const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
    if (error) throw new Error(errorText(error));
    return 'signin';
  }

  /** Returns true when the account still needs a name and birth year. */
  async function verifyCode(email: string, code: string, mode: CodeMode): Promise<boolean> {
    if (!supabase) throw new Error('Offline');
    const { data, error } = await supabase.auth.verifyOtp({ email, token: code, type: mode === 'upgrade' ? 'email_change' : 'email' });
    if (error || !data.session) throw new Error(errorText(error ?? 'Sign-in failed'));
    const { data: profile } = await supabase.from('profiles').select('display_name').eq('id', data.session.user.id).maybeSingle();
    await loadAll(data.session);
    return !profile?.display_name;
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
    if (!supabase) throw new Error('Offline');
    const { data, error } = await supabase.functions.invoke('test-purchase', { body: { product, type, refund } });
    if (error) throw new Error(errorText(error));
    if (data?.error) throw new Error(data.error);
    await refresh();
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

  return { ...state, sendCode, verifyCode, completeProfile, rename, setLook, signOut, deleteAccount, testPurchase, downloadSave, uploadSave, refresh };
}

export type Account = ReturnType<typeof useAccount>;

/** One line about the player's plan, for Settings and the Me tab. */
export function planText(ent: Entitlements | null, premiumLocal: boolean) {
  if (ent?.plus_active) {
    const date = ent.plus_expires_at ? new Date(ent.plus_expires_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }) : '';
    if (ent.plus_in_grace) return 'Premium Plus: payment problem, please update your card';
    return ent.plus_will_renew ? `Premium Plus: renews on ${date}` : `Premium Plus: ends on ${date}`;
  }
  if (ent?.premium_lifetime) return 'Premium: yours forever';
  if (premiumLocal) return 'Premium (testing switch)';
  return 'Free';
}
