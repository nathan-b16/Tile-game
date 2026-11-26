// RevenueCat → our database. RevenueCat calls this for every purchase event from the
// App Store, Google Play and the web (RevenueCat Web Billing).
//
// Setup in RevenueCat: Integrations → Webhooks → URL .../functions/v1/revenuecat-webhook,
// Authorization header = the same value as the REVENUECAT_WEBHOOK_SECRET secret.
import { applyEvent, json } from '../_shared/purchases.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  const secret = Deno.env.get('REVENUECAT_WEBHOOK_SECRET');
  if (!secret || req.headers.get('Authorization') !== secret) return json({ error: 'unauthorized' }, 401);

  let body: { event?: Record<string, unknown> };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'bad json' }, 400);
  }
  if (!body.event) return json({ error: 'no event' }, 400);

  try {
    const result = await applyEvent(body.event);
    // 200 even for duplicates and unknown users, so RevenueCat doesn't retry forever.
    return json({ result });
  } catch (e) {
    console.error('apply_purchase_event failed', e);
    return json({ error: 'failed' }, 500); // RevenueCat retries later
  }
});
