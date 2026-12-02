// Connection to the Supabase backend (accounts, cloud save, purchases).
// Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_KEY in .env.local; without them the app
// runs fully offline as before (simulated sign-in and purchases).
import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import Constants from 'expo-constants';
import { AppState, Platform } from 'react-native';

const RAW_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const KEY = process.env.EXPO_PUBLIC_SUPABASE_KEY;

/**
 * Local backend runs on this PC. On a phone "127.0.0.1" is the phone itself, so use the PC's
 * address that Expo already connects to (e.g. 192.168.1.20:8081 → 192.168.1.20:54321).
 */
function resolveUrl(url: string) {
  if (Platform.OS === 'web' || !/127\.0\.0\.1|localhost/.test(url)) return url;
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return host ? url.replace(/127\.0\.0\.1|localhost/, host) : url;
}

export const supabase: SupabaseClient | null =
  RAW_URL && KEY
    ? createClient(resolveUrl(RAW_URL), KEY, {
        auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
      })
    : null;

// Keep the sign-in fresh only while the app is open (Supabase's advice for React Native).
if (supabase && Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

/** Turn a Supabase/function error into a sentence for the player. */
export function errorText(e: unknown) {
  const m = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e);
  if (/network|fetch/i.test(m)) return "Can't reach the server. Check your internet and try again.";
  if (/expired|invalid.*(otp|token)|token.*invalid/i.test(m)) return 'That code is wrong or has expired.';
  return m;
}

/** Server reasons that need a kinder sentence for players. */
const FRIENDLY: [RegExp, string][] = [
  [/test purchases are off/i, "Purchases aren't open yet. They're coming soon."],
  [/non-2xx/i, 'Something went wrong on the server. Please try again in a moment.'],
];

/**
 * Call an Edge Function. When it answers with an error, the player sees the function's own
 * reason ("No League Runs left today…"), not "Edge Function returned a non-2xx status code".
 */
export async function callFunction<T>(name: string, body: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new Error("Can't reach the server. Check your internet and try again.");
  const { data, error } = await supabase.functions.invoke(name, { body });
  let reason: string | null = data?.error ?? null;
  if (error) {
    const ctx = (error as { context?: { json?: () => Promise<{ error?: string }> } }).context;
    reason = typeof ctx?.json === 'function' ? await ctx.json().then((j) => j?.error ?? null).catch(() => null) : null;
    if (!reason) reason = errorText(error);
  }
  if (reason) {
    const nice = FRIENDLY.find(([re]) => re.test(reason!));
    throw new Error(nice ? nice[1] : reason);
  }
  return data as T;
}
