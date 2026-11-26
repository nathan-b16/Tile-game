// TEST ONLY: pretends to be RevenueCat so the whole path (purchase → webhook logic →
// entitlements → app unlocks live) works before RevenueCat and the stores are set up.
// Refuses to run unless ALLOW_TEST_PURCHASES=true (set only in supabase/functions/.env locally).
//
// POST { product: 'premium_lifetime' | 'plus_monthly', type?: 'INITIAL_PURCHASE' | 'RENEWAL' |
//        'CANCELLATION' | 'EXPIRATION' | 'BILLING_ISSUE', refund?: boolean, store?: string }
// with the player's own sign-in token.
import { admin, applyEvent, cors, json } from '../_shared/purchases.ts';

const PRICES: Record<string, number> = { premium_lifetime: 4.99, plus_monthly: 9.99 };
const MONTH = 30 * 24 * 60 * 60 * 1000;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (Deno.env.get('ALLOW_TEST_PURCHASES') !== 'true') return json({ error: 'test purchases are off' }, 403);

  const token = req.headers.get('Authorization')?.replace('Bearer ', '');
  const { data: user, error } = await admin().auth.getUser(token);
  if (error || !user.user) return json({ error: 'sign in first' }, 401);

  const body = await req.json().catch(() => ({}));
  const product = body.product === 'plus_monthly' ? 'plus_monthly' : 'premium_lifetime';
  const type =
    body.type ?? (product === 'plus_monthly' ? 'INITIAL_PURCHASE' : 'NON_RENEWING_PURCHASE');
  const now = Date.now();

  const event = {
    id: crypto.randomUUID(),
    type,
    app_user_id: user.user.id,
    product_id: product,
    store: body.store ?? 'TEST',
    price: PRICES[product],
    currency: 'USD',
    event_timestamp_ms: now,
    purchased_at_ms: now,
    expiration_at_ms: product === 'plus_monthly' ? now + MONTH : null,
    cancel_reason: body.refund ? 'CUSTOMER_SUPPORT' : body.type === 'CANCELLATION' ? 'UNSUBSCRIBE' : null,
    environment: 'SANDBOX',
  };
  try {
    return json({ result: await applyEvent(event), event });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
