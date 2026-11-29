// Website settings. Local development values: the Supabase backend from scripts/supabase.ps1.
// For the cloud project, replace the URL and the publishable key (both are safe to publish).
window.TWIRLY_CONFIG = {
  supabaseUrl: 'http://127.0.0.1:54321',
  supabaseKey: 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH',
  // true = checkout is a test purchase through the server (no money). Set to false once
  // RevenueCat Web Billing is set up and fill in purchaseLinks below.
  testPurchases: true,
  // RevenueCat Web Purchase Links, one per product. The account id is added automatically.
  purchaseLinks: {
    premium_lifetime: '',
    plus_monthly: '',
    plus_yearly: '',
  },
  prices: {
    premium_lifetime: { now: 2.99, was: 4.99, note: 'Launch-week price' },
    // Launch week: the first month is $3.99 (an introductory offer), then $7.99.
    plus_monthly: { now: 7.99, per: 'month', first: 3.99 },
    plus_yearly: { now: 59.99, per: 'year', save: 37 },
  },
};
