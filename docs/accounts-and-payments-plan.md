# Twirly Tiles: accounts, profile and payments (app + web)

Plan from 2026-11-26. Builds on [league-system.md](league-system.md) (accounts, backend) and [pricing-plan.md](pricing-plan.md) (tiers).

**Goal:** one account per player that works in the app and on the website. A player can buy in the app (App Store / Google Play) or on the website, and whatever they buy shows up everywhere within seconds.

---

## Status (2026-11-26)

**Built and tested locally (Supabase in Docker):**
- **Backend:** `supabase/migrations/20261126000000_accounts.sql`. Tables: profiles, accounts_private, entitlements, purchase_events, grants (monthly gifts), game_saves, devices, settings. Security rules let players read only their own private data and never write entitlements, purchases or gifts.
- **Server functions** (`supabase/functions/`):
  - `revenuecat-webhook` (checks the secret header, ignores repeated events)
  - `test-purchase` (local stand-in for the stores, refused unless `ALLOW_TEST_PURCHASES=true`)
  - purchase logic in `apply_purchase_event()`: Premium, Plus, renewals with the gift, cancel, expiry, payment problem, refunds
- **App** (`src/backend.ts`, `src/account.ts`, `src/sync.ts`):
  - a guest account is created silently on first launch
  - email sign-in with a 6-digit code, upgrading the guest in place, or signing in to an existing account
  - name and birth year saved on the server (under-13s get a generated name)
  - rename with the 30-day rule, sign out, delete account
  - cloud save merged with "keep the higher value"
  - **Premium unlocks live** when bought anywhere
  - monthly gift added to the wallet with a message
  - paywall with Premium and Premium Plus
  - "Your plan" line in Settings, with where to manage the subscription
  - testing rows for renew, cancel, expire, payment fails and refund
- **Tested end to end in the browser:**
  - a guest adds an email, receives the code, picks a name, gets a cloud save
  - Plus bought, 150 stars arrive (5 crowns were added to the gift on 2026-11-29)
  - Plus expires; a Premium purchase sent through the webhook from outside unlocks the open app within about a second
  - sign out leaves a clean guest; signing in again restores the name, Premium and stars
- **Server checks:**
  - a duplicate event is ignored
  - a webhook call without the secret is refused (401)
  - a player can't write their own entitlements (403)
  - a gift can be claimed only once

**How to run it:**
1. `.\scripts\supabase.ps1 start` (Supabase in Docker; Windows blocks the native `supabase.exe` on this PC, so the CLI runs in a container). Stop with `.\scripts\supabase.ps1 stop`.
2. `.env.local` points the app at it. Delete the two lines to run offline with simulated sign-in and purchases.
3. Restart `npx expo start` after changing `.env.local`.
4. Sign-in emails go to the local mailbox: http://127.0.0.1:54324. Database admin: http://127.0.0.1:54323.
5. On a phone, the app uses the PC's network address automatically. Windows Firewall may need to allow port 54321.

**Not built yet (needs your accounts):**
- **Sign in with Apple / Google:** needs an Apple Developer account and a Google Cloud OAuth client (the buttons say so for now).
- **Real store purchases:** a RevenueCat project, products `premium_lifetime` and `plus_monthly` in App Store Connect and Google Play Console, `react-native-purchases` (needs a development build, not Expo Go).
- **Web checkout (live):** RevenueCat Web Billing with a Stripe account. The website pages are built (see below); live mode only needs the purchase links in `web/assets/config.js` and `testPurchases: false`.

**Website pages (`web/`, built and tested):**
- `premium.html`: both plans, comparison table, FAQ, sign-in dialog, checkout (test mode: no money).
- `success.html`: waits for the unlock, then tells the player to open the app.
- `account.html`: plan, cancel or resume a website subscription, purchase history, monthly gifts, sign out, delete account.
- `terms.html`, `privacy.html`, `refunds.html`: drafts with gaps marked [To complete].
- The landing page links to Premium and Account.
- Shared code is in `web/assets/`: `site.css`, `site.js` (connection, sign-in dialog) and `config.js` (backend URL, test mode, prices).
- **Tested:**
  - signed in on the website with the app's email; the existing account was recognised ("You own Premium")
  - bought Premium Plus; the open app showed the gift live and the wallet went 150 → 300
  - cancelled on the website; the app's Settings showed "ends on 26 December"
  - the phone-width layout has no horizontal scroll
- **Cloud project:** a Supabase project for the public webhook URL; then `db push`, `functions deploy`, and the secrets `REVENUECAT_WEBHOOK_SECRET` and the RevenueCat API key.
- **Other:**
  - clean up guest accounts that are never used (signing out leaves one behind)
  - move the star wallet to server-only writes along with the League backend (today the cloud save keeps the higher wallet value)
  - sign-in email sending through a real email service (SMTP) in the cloud project

---

## 0. Decisions

1. **Backend:** built locally on Supabase in Docker. The web checkout needs a public server for payment webhooks, so a **cloud project** is still needed by the time payments are tested.
2. **Second plan:** decided 2026-11-29 (section 2.3):
   - name **Premium Plus**, $7.99 a month or $59.99 a year
   - launch-week first month $3.99, no free trial
   - monthly gift of 150 stars and 5 crowns, 8 clues a day
   - Midnight Velvet wood for members
3. **Crowns in the monthly plan:** decided. 5 a month (section 2.3).
4. **Who is the seller on the web:** left open on purpose (2026-11-29). Either you sell through Stripe and handle sales tax/VAT, or a "merchant of record" handles tax for you (section 9). It must be decided before the website takes real money.

---

## 1. One account everywhere

### 1.1 How players get an account
| Where | How |
|---|---|
| App, first launch | A **guest account** is created silently (no screen). Progress saves to it. |
| App, later | "Create account": **Sign in with Apple**, **Google**, or **email code**. The guest account is upgraded in place, so nothing is lost. |
| Website | The **same three sign-in options**. Signing in with the same Apple ID / Google account / email reaches the same account as in the app. |

- **Buying on the web requires signing in.** A guest has no email or login, so the website can't find their account. The website says: "Create a free account in the app first, or sign in with the same Apple ID / Google account you use in the app."
- **Linking more sign-in methods** (Apple + email on one account) from the Me tab, so a player who changes phones or platforms can always get back in.
- **Apple "Hide my email":** Apple may give a private relay address. That's fine: the account is keyed by the Apple user ID, not the email.
- **Sign in with Apple on the web** needs extra Apple setup (a Services ID, domain verification, a return URL). Google needs a web OAuth client. Both are one-time configuration.

### 1.2 Everything the profile needs

Public (others can see):
| Field | Notes |
|---|---|
| Display name | 3–16 characters, filtered, one free rename per 30 days (already built in the app) |
| Rank badge, title, banner | From the League and Workshop |
| Trophy count, Hall of Fame entries | |

Private (only the player and the server):
| Field | Why |
|---|---|
| Account ID | Links app, web, RevenueCat and Supabase together (RevenueCat "app user ID" = this ID) |
| Sign-in methods | Apple / Google / email, with link and unlink |
| Email | Receipts, account recovery, payment problems. Never shown publicly |
| Birth year → age band | Under-13 players get a generated name, **can't buy on the web**, no marketing email |
| Country | Taxes, regional prices, league fairness checks |
| Entitlements | Premium, Premium Plus status, expiry, where it was bought (section 3) |
| Wallet | Stars (spendable), stars earned, crowns, streak shields. **Server-written only** |
| Inventory and equipped items | Woods, tile animations, banners, titles, trophies |
| Purchase history | What, when, where (App Store / Google Play / web), price, status (active / refunded) |
| Monthly grants received | So a renewal never pays out twice (section 2.2) |
| Consents | Terms and privacy version accepted and when; marketing email yes/no; notification choices |
| Devices | Device IDs and push tokens (notifications, multi-account checks) |
| Game progress | Tier stars, level bests, Endless records, League history (already in the local save) |
| Status flags | Banned, muted, deletion requested |

### 1.3 Account screens to add or extend
- **Me → Account:** sign-in methods (link/unlink), email, **Your plan** card (section 7), purchase history, Restore purchases, Delete account.
- **Website → Account:** the same "Your plan" card, receipts, **Manage subscription** (cancel, change card) for web subscriptions, Delete account.
- **Delete account with an active subscription:** warn first ("Your Premium Plus subscription keeps billing until you cancel it in the App Store / Google Play / on the website"). Apple and Google subscriptions can't be cancelled by us.

---

## 2. The two plans

| | Free | **Premium** $4.99 once | **Premium Plus** $7.99 / month or $59.99 / year |
|---|---|---|---|
| Classic boards, Daily puzzle | ✓ | ✓ | ✓ |
| Shapes, Twists, unlimited Endless | — | ✓ | ✓ |
| Weekly League | Read-only | ✓ | ✓ |
| Carpentry Workshop | — | ✓ | ✓ |
| Clues per day | 1 | 5 | **8** |
| Monthly stars | — | — | 150 stars each month |
| Monthly crowns | — | — | 5 crowns each month (see 2.3) |
| Members-only extras | — | — | **Midnight Velvet** wood background (the first one); more later |

### 2.1 Rules between the plans
- **Premium Plus includes everything in Premium** while it's active.
- **Someone who bought Premium keeps it forever**, even after cancelling Plus.
- **Someone who only had Plus and cancels** goes back to Free, but **keeps everything they bought with stars or earned** (woods, animations, banners, trophies, titles). Only access to Premium games and the League stops.
- **Upgrading:** a Premium owner can add Plus at any time (no discount needed, since Premium is a one-time purchase they keep).

### 2.2 How the monthly gift works
- Paid out by the **server** when a payment goes through: the first purchase and each renewal (RevenueCat sends an event for each).
- Each payout is stored with the payment's event ID, so the same renewal can't pay twice, even if the event arrives twice.
- **Missed months don't stack:** if a subscription lapses for 2 months and restarts, the player gets one month's gift.
- **Refund of a month:** that month's gift is taken back if it hasn't been spent; if it has, the wallet can't go below 0 and the account is flagged.
- The app shows a small ceremony: "Your monthly gift: +150 stars and +5 crowns".

### 2.3 Name, price and gift (decided 2026-11-29)
- **Name:** Premium Plus.
- **Price:** $7.99 a month (lowered from $9.99).
- **Monthly gift:** 150 stars and **5 crowns**.
  - 5 crowns equals one 3rd place in the League.
  - Wood backgrounds (50 crowns) get a little easier to buy, but are still mostly earned in the League.
  - The amounts live in the `settings` table (`plus_monthly_gift`), so they can change without an app update.
- **Yearly price:** **$59.99 a year** ("save 37%" against 12 × $7.99). Yearly members still get the gift **every month**:
  - the first one comes with the purchase and with each yearly renewal
  - the other eleven come from a daily scheduled job, `grant_yearly_gifts`, at 03:00 UTC
- **Launch week:** Premium is $2.99, and Premium Plus monthly is **$3.99 for the first month**, then $7.99. In the stores this is an introductory offer.
- **Free trial:** none.
- **Clues:** 8 a day with Premium Plus.
- **Members-only extra:** the **Midnight Velvet** wood background, free while Premium Plus is active. If the subscription ends, the app goes back to Birch, and Midnight Velvet returns when they subscribe again.

---

## 3. Entitlements: the single answer to "what does this player have?"

**RevenueCat** keeps track of purchases from all three places (App Store, Google Play, web) under one account ID. Our server copies the result into Supabase so the app, the website and the League server all read it from one place.

### Products in RevenueCat
| Product | Type | Stores | Gives entitlement |
|---|---|---|---|
| `premium_lifetime` | One-time (non-consumable) | App Store, Google Play, Web | `premium` |
| `plus_monthly` | Auto-renewing subscription | App Store, Google Play, Web | `premium` + `plus` |
| `plus_yearly` | Auto-renewing subscription | all | `premium` + `plus` |

### `entitlements` table (Supabase)
| Column | Meaning |
|---|---|
| user_id | The account |
| premium | true if `premium_lifetime` is owned **or** Plus is active |
| premium_source | lifetime / plus / promo / family_sharing |
| plus_active | Subscription currently paid |
| plus_expires_at | End of the current paid period |
| plus_will_renew | false after the player cancels (still active until expiry) |
| plus_in_grace | Payment failed, store is retrying; keep access a few days |
| plus_store | app_store / play_store / web (where to manage it) |
| updated_at, last_event_id | For debugging and ordering events |

Rules:
- **Only the server writes this table** (RevenueCat webhook handler). The app and website can only read their own row.
- The League server checks `premium` before every League Run (already planned in league-system.md).

---

## 4. How a purchase reaches the app (the connection)

```
 Buy in app (Apple/Google)      Buy on the website (card)
          │                               │
          ▼                               ▼
   RevenueCat SDK in app         RevenueCat Web Billing (Stripe)
          └───────────────┬───────────────┘
                          ▼
              RevenueCat (one customer = our account ID)
                          │ webhook (signed)
                          ▼
           Supabase Edge Function "revenuecat-webhook"
             • checks the signature
             • ignores events already handled (event ID)
             • updates entitlements, purchase history
             • pays the monthly gift (Plus renewals)
                          │
                          ▼
          Supabase tables  ──(Realtime)──►  App updates within seconds
                                             Website account page
```

In the app:
1. **Signed in → `Purchases.logIn(accountId)`** so RevenueCat knows who this phone belongs to.
2. **Listening for changes:** the app subscribes to its own `entitlements` row with Supabase Realtime. A web purchase unlocks the app while it's open: Premium games open, the paywall closes, and a "Premium is on, thanks!" message shows.
3. **Also refreshes** when the app comes to the foreground and after any purchase or restore, in case Realtime was disconnected.
4. **Offline:** the last known entitlements are cached on the phone, so Premium keeps working without internet (League still needs internet).
5. **Restore purchases:** asks RevenueCat to re-check the store, then refreshes from Supabase.

On the website: after checkout, the success page polls the account's entitlements until the webhook has landed (usually a few seconds), then shows "You're Premium! Open Twirly Tiles on your phone, it's already unlocked."

---

## 5. The web payment page

### Pages (in `web/`)
1. **Landing page** (done): adds a **"Get Premium"** link.
2. **/premium:** the two plans side by side, what each includes, the price in the visitor's currency, FAQ (Is it the same account? How do I cancel?).
3. **Sign in:** Apple / Google / email code (Supabase Auth on the web). Under-13 → "Ask a parent" message, no checkout.
4. **Checkout:** RevenueCat Web Billing (card, Apple Pay and Google Pay in the browser, via Stripe). The account ID is passed in, so the purchase lands on the right account.
5. **Success:** waits for the unlock (section 4), then "Open the app".
6. **/account:** your plan, renewal date, receipts, cancel or change card (web subscriptions), delete account.
7. **Legal pages:** Terms of sale, refund policy, privacy policy, contact.

### Hosting
- The pages are static plus a little JavaScript: **Cloudflare Pages, Netlify or Vercel** (free tiers are enough).
- Secrets (RevenueCat secret key, webhook secret) live only in Supabase Edge Functions, never in the web page.
- HTTPS, a real domain (e.g. twirlytiles.com), and the same domain verified for Sign in with Apple.

---

## 6. Store rules to check before launch

Rules change often; read the current versions before release.
- **Apple and Google both allow** an app to unlock things that were bought on your website, as long as the same things **can also be bought in the app** (Apple's "multiplatform services" rule). We offer both, so this is fine.
- **Telling players in the app that it's cheaper on the web, or linking to the web checkout from the app,** is restricted and depends on the country. Simplest rule: **the app never mentions web prices or links to the web checkout.** The website and email can.
- **Subscriptions bought on the web are managed on the web**, not in the App Store. The app's "Your plan" card says where to manage each one (`plus_store`).
- **Family Sharing** (Apple) applies only to App Store purchases.
- **Restore purchases** stays required in the app.

---

## 7. "Your plan" card (app and web)

Shows one of:
- Free: "Get Premium" button (in the app: the store purchase; on the web: checkout).
- Premium: "Premium, yours forever." + Premium Plus upsell.
- Premium Plus: "Renews on 3 January, $7.99" or "Ends on 3 January" (if cancelled) or "Payment problem, update your card" (grace period), plus "Manage" (opens the right place: App Store, Google Play or the website).

---

## 8. Edge cases

| Case | What happens |
|---|---|
| Bought on the web, app is open | Unlocks within seconds via Realtime |
| Bought on the web, app is offline | Unlocks the next time it connects |
| Bought on iPhone, plays on Android | Works after signing in with the same account |
| Guest buys in the app, then creates an account | The purchase moves to the new account (RevenueCat alias on `logIn`) |
| Two accounts, purchase on the wrong one | Support tool to move a purchase between accounts |
| Owns Premium and subscribes to Plus | Allowed; the website and app say "You already own Premium, Plus adds the monthly gift" |
| Subscribes twice (App Store and web) | Warn before checkout if Plus is already active anywhere |
| Refund or chargeback | Entitlement removed; unspent monthly gift taken back |
| Payment fails on renewal | Grace period (keep access a few days), "update your card" message, then back to Free or Premium |
| Price change | Stores require notice to subscribers; existing web subscribers keep their price until told |
| Delete account with active subscription | Warning (section 1.3); web subscription cancelled automatically; store ones must be cancelled by the player |
| Under 13 | No web checkout; in-app purchases go through the parent's store controls |
| Launch-week price ($2.99) | Run the same discount on the web, or keep the web at full price |

---

## 9. Money, tax and legal (non-code tasks)

- **Merchant of record:** with Stripe (through RevenueCat Web Billing), **you are the seller**, so you're responsible for sales tax / VAT in each country (Stripe Tax can calculate and collect it, for a fee). Alternatives like Paddle act as the seller and handle tax for you, at a higher fee. Check which ones RevenueCat supports when building.
- **Fees, roughly:** stores 15% (small-business programs); Stripe about 2.9% + 30¢; RevenueCat free up to a revenue limit, then about 1%.
- **Business setup:** a business or sole-trader registration, bank account, tax forms with Apple, Google and Stripe.
- **Documents:** Terms of sale, refund policy (EU players can cancel within 14 days unless they agree to instant access), privacy policy (covers payments, email, analytics).
- **Receipts:** sent automatically by Stripe/RevenueCat for web purchases.

---

## 10. Build order

1. **Backend and accounts** (league-system.md phase 1): Supabase project, guest accounts, Apple / Google / email sign-in, profile fields from 1.2, cloud save of the current local save, account deletion.
2. **In-app purchases:** RevenueCat project, products `premium_lifetime` and `plus_monthly` in App Store Connect and Google Play Console, `react-native-purchases` in the app (needs a **development build**: it doesn't run in Expo Go), real paywall replacing the simulated one, Restore purchases.
3. **Webhook and sync:** `revenuecat-webhook` Edge Function, `entitlements` and purchase history tables, Realtime listener in the app, "Your plan" card.
4. **Monthly gift:** payout on each paid period, the app's "monthly gift" ceremony.
5. **Website accounts:** sign-in on the web (same providers), /account page.
6. **Web checkout:** RevenueCat Web Billing with Stripe, /premium page, success page, legal pages, tax setup.
7. **Testing:** sandbox purchases on iPhone and Android, Stripe test mode on the web, refunds, renewals (sandbox subscriptions renew every few minutes), cancel, grace period, cross-platform restore.
8. **Launch:** real domain, live keys, store review.

---

## 11. Did we miss anything? (checklist)

Things that were not in the original idea and are now in this plan:
- Guests can't buy on the web; they need an account first (1.1).
- Sign in with Apple and Google need separate web setup (1.1).
- Cancelling a subscription and refunds must take access (and unspent gifts) away (2.1, 8).
- Monthly gifts must not pay twice or stack (2.2).
- Crowns in a paid plan affect League fairness (2.3).
- The app can't advertise web prices or link to the web checkout in most countries (6).
- Web subscriptions are cancelled on the website, store ones in the stores (6, 7).
- Taxes on web sales are your job unless you use a merchant of record (9).
- Under-13 players can't buy on the web (1.2).
- Account deletion with an active subscription (1.3).
- `react-native-purchases` needs a development build instead of Expo Go (10).
- Terms of sale, refund policy and privacy policy are required before taking money (9).
