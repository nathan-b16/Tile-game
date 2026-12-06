# Launch day preparation

For the closed test (December 2026), some parts of the app were **switched off, not deleted**. All
their code is still in the app; each one comes back by flipping one switch. This page lists every
switch, where it is, and what to set it to on launch day, so nothing is forgotten.

After changing the app's switches: run `npm run check`, commit, then make the production build (or
send an update with `npx eas-cli@latest update --channel production --message "Launch"`).

---

## 0. During the closed test: opening games one update at a time

Plan: open Flower, Flash, Echo and unlimited Endless to everyone during the test, in steps, so the
app keeps getting new versions.

**Switches** in `src/levels.ts`:

```ts
export const FREE_FOR_TEST = new Set<number>([]);   // add 8 Flower, then 5 Flash, then 12 Echo
export const ENDLESS_UNLIMITED = false;              // true = no 3-runs-a-day limit
```

- **A game in the set is open at once**, without the unlock chain (changed 2026-12-06, when 4 by 4
  became Coming soon and the chain's first step, a 4 by 4 win, could no longer be reached).
- **Now:** `new Set<number>([12])`: Echo is open to everyone.

**Classic 4 by 4** is held back too (decided 2026-12-06): `CLASSIC_HIDDEN` in `src/levels.ts`.

```ts
export const CLASSIC_HIDDEN = new Set<TierKey>([4]);   // launch: new Set<TierKey>([])
```

It is hidden (never on the home screen; in All games a plain "Coming soon" row with no name or picture sits below 3 by 3), and 3 by 3 is the biggest Classic board. Stars players already have on it are kept.

**Survival and Classic Survival** are locked too (decided 2026-12-06): `ENDLESS_LOCKED` in `src/levels.ts`. They show in All games with their name, a lock and "Coming soon", and can't be played; records already set are kept. League Runs aren't affected.

```ts
export const ENDLESS_LOCKED = true;   // open them: false
```

**How to send each step, so Google Play sees it:** Google Play only sees versions you **upload**.
An EAS Update (`eas update`) reaches testers' phones but Google never sees it. So for each step:

```powershell
npx eas-cli@latest build --platform android --profile production
```

then upload the new `.aab` to the closed testing track in Play Console (Test and release → Closed
testing → Create new release), with release notes ("New game: Flower"). The version number goes up
by itself.

At launch these switches don't matter any more once `PREMIUM_SHOWN` is on (Premium players get
everything anyway). Decide then whether Flower, Flash, Echo and unlimited Endless stay free (keep
them in the switches) or become Premium again (empty the set, `ENDLESS_UNLIMITED = false`).

---

## 1. The six held-back games

**Now:** Cubes, Triangles, Honeycomb, Mirror, Turned and Spot the Change show as a plain
"Coming soon" row (no name, no picture) and can't be played.

**Switch:** `COMING_SOON` in `src/levels.ts`

```ts
export const COMING_SOON = new Set<number>([14, 10, 4, 6, 7, 13]);
```

**Launch:** remove the ids of the games you're releasing. To release all six:

```ts
export const COMING_SOON = new Set<number>([]);
```

Ids: 14 Cubes · 10 Triangles · 4 Honeycomb · 6 Mirror · 7 Turned · 13 Spot the Change.

---

## 2. The Premium page and every Premium button

**Now:** the Premium page is hidden, along with Settings → Purchases (Get Premium, Compare plans,
Restore purchases), the "Get Premium" link on the Me tab and "See Premium" in the Workshop.
Premium-only parts say "Coming soon" instead: Flower, Flash and Echo in All games, and the Workshop.
Endless says "New runs tomorrow" instead of "Premium has unlimited runs".

**Switch:** `PREMIUM_SHOWN` in `src/Paywall.tsx`

**Launch:** `export const PREMIUM_SHOWN = true;`

---

## 3. Buying Premium

**Now:** the buy buttons say "Coming soon" ("Premium opens for purchase at launch").

**Switch:** `PURCHASES_OPEN` in `src/Paywall.tsx`

**Launch:** `export const PURCHASES_OPEN = true;`, **only after** Google Play Billing is connected:
- Create the products in Play Console (Monetize → Products): `premium_lifetime`, `plus_monthly`,
  `plus_yearly`.
- Connect RevenueCat, and point its webhook at the `revenuecat-webhook` Edge Function (already in
  `supabase/functions/`).
- Replace the test purchase in `buy()` (App.tsx) with the real store purchase.
- In Play Console, answer **Yes** to "in-app purchases" (it's **No** for the closed test).

Also check `LAUNCH_WEEK` in `src/Paywall.tsx` (the launch-week prices): `true` for launch week,
then `false`.

---

## 4. The League needs Premium again

**Now:** everyone signed in can play League Runs.

There are **two switches**, and both must change:

1. **App:** `LEAGUE_NEEDS_PREMIUM` in `src/levels.ts` → `export const LEAGUE_NEEDS_PREMIUM = true;`
2. **Server:** in Supabase → SQL Editor, run:

   ```sql
   update public.app_settings set league_needs_premium = true;
   ```

   Check: `select league_needs_premium from public.app_settings;` → `true`.

(The setting comes from `supabase/migrations/20261202000000_league_open.sql`.)

---

## 5. The testing controls

**Now:** off everywhere, including your own builds: Unlock everything and the Premium switch (All
games), the Testing row (Workshop: +50 crowns, +100 stars, Gold burst, Premium on/off) and
Settings → Testing (store events, Reset everything).

**Switch:** `TESTING` in `src/testing.ts`

**Launch:** keep it `false`. To use the controls while developing, set it to `__DEV__` (they then
show only with `npx expo start`, never in a store build).

---

## 5b. Sign in with Apple / Google

**Now:** the sign-in screen only shows "Continue with email" (the Apple and Google buttons aren't
set up, so they're hidden).

**Switch:** `SOCIAL_SIGN_IN` in `src/SignIn.tsx`

**Launch (optional):** set it to `true` only after Apple and Google sign-in are set up (Apple
Developer and Google Cloud keys, enabled in Supabase → Authentication → Providers, and the app's
sign-in code wired to them). Then also tick **OAuth** in Play Console → Data safety → account
creation methods.

---

## 6. Server and accounts

- [ ] **`ALLOW_TEST_PURCHASES`** stays **unset** in the cloud (Edge Functions → Secrets). With it set,
      anyone could give themselves Premium.
- [ ] **Email rate limit:** Supabase → Authentication → Rate Limits → "emails sent per hour". Raise it
      above 30 for launch traffic (Resend's free plan allows 100 a day / 3,000 a month; upgrade if needed).
- [ ] **Testers' data:** decide whether to keep test League weeks and accounts, or clear them before launch.

---

## 7. Website and store listing

Done for the closed test: `web/privacy.html` and `web/terms.html` are filled in, account deletion is
explained at `https://twirlytiles.nsg-labs.app/privacy#delete` (the link for Play Console's data
safety form), and Settings links to both pages and to support@nsg-labs.app.

For launch:
- [ ] `web/terms.html`, "Premium" section: replace "Premium isn't on sale yet" with the real
      details (prices, subscriptions renew until cancelled, cancelling in the store, refunds).
- [ ] `web/_redirects`: the website's purchase pages (`/premium`, `/account`, `/refunds`, `/success`)
      redirect to the home page. Remove those lines if the website should sell Premium too.
- [ ] `web/privacy.html`: check the list of services is still right (add RevenueCat once billing is in).
- [ ] Play Console: data safety form and in-app products updated for purchases.
- [ ] Play Console → Content rating: redo the questionnaire. "Purchases of digital goods" was
      answered **No** for the closed test; with Premium on sale it's **Yes**.
- [ ] Have a lawyer read both pages before taking real payments.

---

## Quick list

| What | Where | Closed test | Launch |
|---|---|---|---|
| Free games during the test | `FREE_FOR_TEST`, `src/levels.ts` | empty, then 8 → 5 → 12 | your call |
| Survival and Classic Survival locked | `ENDLESS_LOCKED`, `src/levels.ts` | `true` | `false` |
| Endless without the daily limit | `ENDLESS_UNLIMITED`, `src/levels.ts` | `false`, later `true` | your call |
| Held-back games | `COMING_SOON`, `src/levels.ts` | 6 ids | empty (or fewer) |
| Premium page and buttons | `PREMIUM_SHOWN`, `src/Paywall.tsx` | `false` | `true` |
| Buying | `PURCHASES_OPEN`, `src/Paywall.tsx` | `false` | `true` (after billing) |
| League needs Premium (app) | `LEAGUE_NEEDS_PREMIUM`, `src/levels.ts` | `false` | `true` |
| League needs Premium (server) | `app_settings.league_needs_premium` | `false` | `true` (SQL above) |
| Testing controls | `TESTING`, `src/testing.ts` | `false` | `false` |
| Launch-week prices | `LAUNCH_WEEK`, `src/Paywall.tsx` | `true` | `true`, then `false` |
