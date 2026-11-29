// TEST ONLY: pretends to be RevenueCat so the whole path (purchase → webhook logic →
// entitlements → app unlocks live) works before RevenueCat and the stores are set up.
// Refuses to run unless ALLOW_TEST_PURCHASES=true (set only in supabase/functions/.env locally).
//
// POST { product: 'premium_lifetime' | 'plus_monthly' | 'plus_yearly', type?: 'INITIAL_PURCHASE' |
//        'RENEWAL' | 'CANCELLATION' | 'UNCANCELLATION' | 'EXPIRATION' | 'BILLING_ISSUE',
//        refund?: boolean, store?: string }
// with the player's own sign-in token.
import { admin, applyEvent, cors, json } from '../_shared/purchases.ts';

const PRODUCTS = ['premium_lifetime', 'plus_monthly', 'plus_yearly'] as const;
type Product = (typeof PRODUCTS)[number];

/** Store prices (USD). Launch week: Premium $2.99, Plus monthly $3.99 for the first month. */
const PRICES: Record<Product, number> = { premium_lifetime: 4.99, plus_monthly: 7.99, plus_yearly: 59.99 };
const LAUNCH_PRICES: Partial<Record<Product, number>> = { premium_lifetime: 2.99, plus_monthly: 3.99 };
const LAUNCH_WEEK = true; // in the stores this is an introductory offer set in App Store Connect / Play Console

const DAY = 24 * 60 * 60 * 1000;
const PERIOD: Partial<Record<Product, number>> = { plus_monthly: 30 * DAY, plus_yearly: 365 * DAY };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (Deno.env.get('ALLOW_TEST_PURCHASES') !== 'true') return json({ error: 'test purchases are off' }, 403);

  const token = req.headers.get('Authorization')?.replace('Bearer ', '');
  const { data: user, error } = await admin().auth.getUser(token);
  if (error || !user.user) return json({ error: 'sign in first' }, 401);

  const body = await req.json().catch(() => ({}));
  const product: Product = PRODUCTS.includes(body.product) ? body.product : 'premium_lifetime';
  const isPlus = product !== 'premium_lifetime';
  const type = body.type ?? (isPlus ? 'INITIAL_PURCHASE' : 'NON_RENEWING_PURCHASE');
  const first = type === 'INITIAL_PURCHASE' || type === 'NON_RENEWING_PURCHASE';
  const intro = LAUNCH_WEEK && first && LAUNCH_PRICES[product] !== undefined;
  const now = Date.now();

  const event = {
    id: crypto.randomUUID(),
    type,
    app_user_id: user.user.id,
    product_id: product,
    store: body.store ?? 'TEST',
    price: intro ? LAUNCH_PRICES[product] : PRICES[product],
    period_type: intro && isPlus ? 'INTRO' : 'NORMAL',
    currency: 'USD',
    event_timestamp_ms: now,
    purchased_at_ms: now,
    expiration_at_ms: PERIOD[product] ? now + PERIOD[product]! : null,
    cancel_reason: body.refund ? 'CUSTOMER_SUPPORT' : body.type === 'CANCELLATION' ? 'UNSUBSCRIBE' : null,
    environment: 'SANDBOX',
  };
  try {
    return json({ result: await applyEvent(event), event });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
