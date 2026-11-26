// Shared helpers for the purchase functions.
import { createClient } from 'npm:@supabase/supabase-js@2';

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

/** Server client with full rights (only used inside functions, never in the app or website). */
export function admin() {
  const url = Deno.env.get('SUPABASE_URL')!;
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SECRET_KEY')!;
  return createClient(url, key, { auth: { persistSession: false } });
}

/** Apply one RevenueCat-style event (see apply_purchase_event in the migration). */
export async function applyEvent(event: Record<string, unknown>) {
  const { data, error } = await admin().rpc('apply_purchase_event', { e: event });
  if (error) throw new Error(error.message);
  return data as string;
}
