# Twirly Tiles: roadmap for missing features and engineering

Written 2026-11-29 after a review of the whole project. Covers two groups:

- **Part A:** features planned in the other documents but not built yet.
- **Part B:** engineering work behind the scenes: crash reporting, analytics, tests, code structure.

Builds on:
- [league-system.md](league-system.md): the League rules, weekly cycle and anti-cheat. Part A3 says *how to build* them and doesn't repeat the rules.
- [accounts-and-payments-plan.md](accounts-and-payments-plan.md): accounts, purchases, the existing tables.
- [app-screens.md](app-screens.md): screens and flows.
- [pricing-plan.md](pricing-plan.md): what's free and what's Premium.

Sizes are rough: **S** = a day or two, **M** = about a week, **L** = two weeks or more (one developer).

---

## Progress (2026-11-29)

**Done:**
- **Settings → Compare plans:** opens the paywall, which leads with the plan table.
- **B3 tests:**
  - 57 unit tests (`npm test`) for the game rules, seeded boards, the Daily schedule, the save merge, old-save upgrades, League weeks and name rules
  - 16 database tests (`.\scripts\supabase.ps1 test db`) for streaks, shields, rewards, purchases, duplicate events and the yearly gifts
- **B4 automatic checks:**
  - `.github/workflows/check.yml` runs on every push: shared-code copy, typecheck, lint and unit tests, plus every database migration and the database tests on a fresh Supabase
  - `npm run check` runs the same app checks locally
- **A6 error screen:** a friendly "Something went wrong / Try again" screen, ready for crash reporting (B1).
- **Shared rules (A3.2, early):** `createRound(def, seed)` builds the same board from the same seed.
  - `src/game.ts` and `src/daily.ts` are copied to `supabase/functions/_shared/` by `npm run sync-shared`; the check fails if the copies are out of date.
- **A1 Daily puzzle and streaks:**
  - Server:
    - migration `…_daily.sql` and the Edge Function `daily`
    - the board is rebuilt from the day plus `DAILY_SECRET`, the clock starts on first open, and one scored try a day
    - answers are checked on the server and the time is measured there
    - streaks with automatic shields; 10 stars every 7 days through `grants`
    - no leaderboard (decided 2026-11-29): the result says what share of today's players solved it (all tiles right), e.g. "17% of players solved it today (1 of 6)"
  - App:
    - "Today's puzzle" card on Home with the streak flame and shields
    - Daily game and result: verdict, time, share of players who solved it, streak, next-puzzle countdown
    - "Streak reward!" message
    - shields are now held on the server

- **12 four-color schemes (2026-11-29):** `src/palettes.ts` (Classic, Sunset plus 10 new), used by Classic boards, four-color Shapes and Twists, and the Daily. Endless stays Classic. 100 unit tests pass, including a color-distance test. Details in [sounds-and-goals-plan.md](sounds-and-goals-plan.md).
- **Tile symbols (2026-11-29):** optional shapes on every color, in Settings → Accessibility.
- **Sounds (2026-11-29):** 27 original sounds and the player, hooked into turns, Check, the check wave, results, buttons, the countdown, gifts, shields and League results. 171 tests. Needs the real-phone latency test. Status and details in [sounds-and-goals-plan.md](sounds-and-goals-plan.md).
- **Next from that plan:** the perfect-board celebration, "One tile away!", the snappier turn, then goals and plaques.

- **A3 League backend (2026-12-01):** built: tables, server-checked League Runs, live standings, the weekly and season close, the results ceremony; all sample players removed. Details and what's left in [league-backend-plan.md](league-backend-plan.md).

**Still to do in A1:** offline play (decided: keeps the streak if sent within 24 hours); streak milestone badges on the profile; the streak-reminder notification (with A5).

**Interim (until A2):** the 10 stars for a shield come from the phone's wallet, while the shield count lives on the server.

---

## Contents

**Part A: missing features**
1. [Daily puzzle and streaks](#a1-daily-puzzle-and-streaks) (M)
2. [The star wallet on the server](#a2-the-star-wallet-on-the-server) (M)
3. [The real League backend](#a3-the-real-league-backend) (L)
4. [Seasons](#a4-seasons) (M)
5. [Push notifications](#a5-push-notifications) (M)
6. [System screens](#a6-system-screens-offline-update-maintenance) (S)
7. [Moderation and the admin page](#a7-moderation-and-the-admin-page) (M)
8. [Guest account cleanup](#a8-guest-account-cleanup) (S)

**Part B: engineering**
1. [Crash reporting](#b1-crash-reporting) (S)
2. [Analytics](#b2-analytics) (S–M)
3. [Automated tests](#b3-automated-tests) (M)
4. [Continuous checks (CI)](#b4-continuous-checks-ci) (S)
5. [Splitting App.tsx](#b5-splitting-apptsx) (M)
6. [Expo Router (optional)](#b6-expo-router-optional) (M)

[Suggested order](#suggested-order) · [Open decisions](#open-decisions)

---

# Part A: missing features

## A1. Daily puzzle and streaks

**Why first:** the Workshop already sells streak shields (10 stars, hold up to 2), but there are no streaks, so players can spend stars on something that does nothing. The Daily puzzle is also the main free-tier reason to open the app every day (pricing-plan.md).

**Until it's built:** hide the Streak shields section in the Workshop (an S-sized change).

### A1.1 The game
- **One puzzle a day, the same board for everyone.** A new puzzle starts at **00:00 UTC**, the same boundary the League uses.
- **Free for everyone,** Premium not needed.
- **One scored try per day.** After that the player can replay it for fun, but the score doesn't change.
- **No clues in the scored try** (pricing-plan.md: clues never count on the Daily leaderboard).
- **Classic boards only** (decided 2026-11-29). No Shapes or Twists; those stay Premium.
- **A different Classic board each weekday,** so the week has a rhythm:

| Day | Board |
|---|---|
| Sunday | 3×3, Classic colors, 15 s |
| Monday | 3×3, Sunset colors, 12 s |
| Tuesday | 4×4, Classic colors, 20 s |
| Wednesday | 3×3, the next color set, 10 s ("quick look") |
| Thursday | 4×4, Sunset colors, 18 s |
| Friday | 4×4, the next color set, 15 s |
| Saturday | 5×5, Classic colors, 25 s ("weekend challenge") |

- **Score:**
  - stars 0–3 with the usual rules (`scoreStars` in `game.ts`), shown on the result and the leaderboard
  - for ranking: tiles right, then the faster rebuild time
  - **Daily stars don't go to the wallet** (decided 2026-11-29). The only stars the Daily pays out are the **streak reward: 10 stars for every 7 days of streak** (A1.2).
- **Daily leaderboard: worldwide only** (decided 2026-11-29). Your rank among everyone today ("You're #1,204 of 8,930") and a top-100 list. No friends view.

### A1.2 Streaks
- **Streak** = consecutive UTC days on which the player **finished** the Daily puzzle, whatever the score. A bad day still keeps the streak, which keeps it friendly.
- **Missed a day:**
  - If the player holds a **shield**, one is used automatically and the streak survives. Next time they open the app they see "A shield saved your 23-day streak!"
  - Without a shield, the streak resets to 0. The **best streak** is kept forever.
- **Shields:**
  - Bought in the Workshop for 10 stars, holding 2 at most (already built).
  - A shield covers **one** missed day. Two missed days in a row use two shields.
- **Streak reward** (decided 2026-11-29): **every 7 days of streak gives 10 stars** (day 7, 14, 21 and so on), given by the server in `submit_daily`.
- **Milestone badges** (no extra stars): 7, 30, 100 and 365 days show a badge on the profile.

### A1.3 Where the board comes from (fairness)
- **The server makes the day's board** from a secret seed: `daily_puzzles(day, seed, def)` is filled by a scheduled job at 23:55 UTC for the next day.
- **The app fetches it with `get_daily()`.** It gets the pattern and the scrambled start, the same way League rounds work.
- **Scoring is checked by the server:** the app sends the final turns and time to `submit_daily()`, and the server checks them against the target. The board is the same for everyone, so a faked score would otherwise top the leaderboard.
- **Offline:**
  - The app can still make a local board from the date (`seeded` random) so the player can practise.
  - That result is marked "offline". It keeps the streak once it's sent later, within 24 hours, but it's left off the leaderboard (decided 2026-11-29).

### A1.4 Database (new migration)
```sql
create table public.daily_puzzles (
  day date primary key,            -- UTC day
  def jsonb not null,              -- LevelDef: shape, rows, palette, seconds, reveal, transform
  seed bigint not null,            -- secret; never sent to the app
  created_at timestamptz default now()
);

create table public.daily_results (
  user_id uuid references auth.users on delete cascade,
  day date references public.daily_puzzles,
  correct int not null, total int not null,
  rebuild_ms int not null,         -- server-measured (see A3.3)
  stars int not null,
  offline boolean not null default false,
  submitted_at timestamptz default now(),
  primary key (user_id, day)       -- one scored try per day
);

create table public.streaks (
  user_id uuid primary key references auth.users on delete cascade,
  current int not null default 0,
  best int not null default 0,
  last_day date,                   -- last day that counted
  shields int not null default 0   -- moves here from the local save (see A2)
);
```
- **Security rules:** players read their own `daily_results` and `streaks`, and the leaderboard through a view that shows names only. They write nothing directly.
- **Functions:**
  - `get_daily()`: today's board, without the seed or the answer
  - `submit_daily(turns int[], rebuild_ms int)`: checks the answer, saves the result, updates the streak and returns the new streak
  - `daily_leaderboard(day)`: the top 100 plus your own place
- **Streak update rule**, inside `submit_daily`:
  - `last_day = today - 1` → `current + 1`
  - `last_day < today - 1` and `shields >= gap - 1` → use the shields and add 1
  - otherwise → `current = 1`
  - `best = max(best, current)`

### A1.5 App screens
- **Home:** a "Today's puzzle" card above the hero showing:
  - the day's board type
  - "Play" or "Done ✓ 2 ★"
  - a streak flame with the day count
  - shield icons
- **Daily game:** the existing memorize → build → check screens (the check reveal animation included).
- **Daily result:** stars, "You're #1,204 today", streak +1 with a little flame animation, "Come back tomorrow" with a countdown.
- **Profile:** current and best streak, and milestone badges.
- **Notifications (A5):** "Your 12-day streak ends in 3 hours" for players who haven't played by 20:00 local time.

### A1.6 Done when
- [ ] Two phones get the same board on the same UTC day.
- [ ] A second scored try on the same day is refused.
- [ ] Skipping a day uses a shield. Skipping with no shield resets the streak, and the best streak stays.
- [ ] The leaderboard shows the correct place, and an offline result never appears on it.
- [ ] The shield purchase in the Workshop writes to the server (A2).

---

## A2. The star wallet on the server

**Problem today:** stars, crowns, shields and owned items live in the save on the phone. The cloud save merges two phones by "keep the higher value". So if you spend 100 stars on phone A, phone B can bring them back. A modified app could also give itself stars.

### A2.1 What moves to the server
| Data | Table | Who writes |
|---|---|---|
| Spendable stars, stars earned, crowns, shields | `wallets` | Server functions only |
| Owned woods, animations, banners | `inventory` | Server functions only |
| Equipped items | `equipped` | The player, through `equip()` (must own the item) |
| Every change | `wallet_ledger` (amount, reason, ref, at) | Server functions only |

### A2.2 How stars are earned
Single-player games (Classic, Shapes, Twists, Endless) run on the phone, so the server can't fully check them. Practical approach:
- **`award_stars(game, level_id, stars, proof)`:**
  - The server **accepts the stars but applies limits:**
    - a level's stars only count up to its best (no farming the same level)
    - a daily cap on stars from Classic boards
    - the same 0–3 range as the game
  - `proof` = the round seed + final turns, so the server *can* re-check a game later or spot-check it. *(Optional; start without it.)*
- **Stars from the Daily puzzle and the League** are given by the server only, because the server checked the game (A1, A3).
- **Monthly Premium Plus gifts** already go through `grants`. Claimed grants are added to `wallets` by the server, not by the app.

### A2.3 How things are bought
- **`buy_item(type, id)`:**
  - checks the price from a server-side `catalog` table (the same prices as `skins.ts`) and the balance
  - writes to the ledger, takes the cost from the wallet and adds the item, all in one transaction
  - returns the new wallet
- **`buy_shield()`:** the same, with the 2-shield limit.
- **The app** shows the wallet from the server, and uses the cached copy offline. **Buying needs internet**, with a message: "Connect to the internet to shop".

### A2.4 Moving existing players over
- On the first launch with A2, the app sends its local wallet and items **once** with `import_local_wallet()`.
- The server accepts it with limits to stop cheating at the switch-over: **at most 999 stars** (decided 2026-11-29) and 200 crowns.
- After that the local values are only a cache.

### A2.5 Done when
- [ ] Spending on phone A is visible on phone B, and B can't undo it.
- [ ] Changing the local save by hand doesn't change the wallet after the next refresh.
- [ ] The ledger explains every change to the balance.

---

## A3. The real League backend

The rules are in league-system.md, sections 3–8. This section covers what to build.

### A3.1 Tables (new migration)
```sql
create table public.seasons (id serial primary key, number int unique, starts_at timestamptz, ends_at timestamptz);
create table public.league_weeks (
  id text primary key,             -- e.g. '2026-W48' (same ids as weekInfo() in leagueData.ts)
  season_id int references public.seasons,
  number int, starts_at timestamptz, ends_at timestamptz,
  status text check (status in ('open','closing','closed')) default 'open'
);
create table public.divisions (
  id bigserial primary key, week_id text references public.league_weeks,
  rank text, number int, size int default 0, unique (week_id, rank, number)
);
create table public.division_members (
  division_id bigint references public.divisions, user_id uuid references auth.users,
  best_rounds int default 0, best_ms int default 0, best_at timestamptz,
  final_place int, outcome text, primary key (division_id, user_id)
);
create table public.attempts (
  id uuid primary key default gen_random_uuid(), user_id uuid, week_id text,
  utc_day date, status text default 'in_progress', -- in_progress / finished / abandoned / rejected
  rounds int default 0, total_ms int default 0, seed bigint not null,
  started_at timestamptz default now(), finished_at timestamptz,
  client_version text, device_id text, flags jsonb default '[]'
);
create table public.attempt_rounds (
  attempt_id uuid references public.attempts, round int,
  shown_at timestamptz, memorize_ms int, submitted_at timestamptz,
  turns int[], correct boolean, rebuild_ms int, primary key (attempt_id, round)
);
create table public.rewards (       -- audit trail of everything the closing job gives
  id bigserial primary key, user_id uuid, week_id text, season_id int,
  kind text, amount int, item text, granted_at timestamptz default now(),
  unique (user_id, week_id, kind)   -- makes the closing job safe to run twice
);
create table public.hall_of_fame (week_id text, rank text, division_id bigint, user_id uuid, name_snapshot text);
```
`profiles.rank` already exists and becomes the player's current rank. `grants` already exists and carries crowns into the wallet.

### A3.2 The board generator on the server
- League boards must be made **on the server**, so the game rules need to live in one place both sides use:
  - **Option 1 (recommended):** move the pure rules (`createRound`, `checkBoard`, `survivalDef`, the seeded random) into a shared folder `shared/` with no React or React Native imports. The app and the Deno Edge Functions both import it.
  - **Option 2:** write the rules again in SQL/PL/pgSQL. Not recommended: two copies would drift apart.
- **Seeded randomness:** `createRound(def, seed)` must give exactly the same board from the same seed on every device. Today it uses `Math.random`, so this needs a small refactor.

### A3.3 Edge Functions (the League Run)
| Function | Does |
|---|---|
| `league-start` | Checks Premium (`entitlements.premium`), a signed-in account, the week open, under 3 attempts today (UTC), and the app version (A6). Places the player in a division on their first run of the week. Creates the `attempts` row with a secret seed and counts the attempt as **used now**. |
| `league-round` | Makes round *n* from `seed + n` with `survivalDef(n, 'league')`. Records `shown_at`. Returns the pattern and the scrambled start, never the answer separately. |
| `league-submit` | Gets the turns. Records `submitted_at` with **the server's clock**. Checks the board. Rebuild time = `submitted_at − (shown_at + memorize time)`, minus a small network allowance (e.g. 300 ms), never below 0. Wrong → the attempt finishes. Updates the division best if it's better. |
| `league-abandon` | Called when the app goes to the background (the rule already built). A scheduled job also marks old `in_progress` attempts `abandoned` after 10 minutes. |
| `league-board` | The player's division standings plus last week's top 3, for the League tab. Standings update live with Realtime on `division_members`. |

**Plausibility checks** inside `league-submit` (from league-system.md section 7):
- reject a rebuild faster than 0.3 s per tile turned
- flag suspiciously steady timings across rounds
- record the device ID and the App Attest / Play Integrity result (hardening phase)

### A3.4 Scheduled jobs (pg_cron in Supabase)
| When (UTC) | Job |
|---|---|
| Sunday 00:00 | Open the new `league_weeks` row (and a new season every 4th week) |
| Every 5 min | Mark stale attempts abandoned |
| Saturday 20:00 | Queue the "4 hours left" pushes (A5) |
| Sunday 00:05 | **Close last week:** final places (ties go to whoever reached the score first), promotions and relegations (top 5 / bottom 5, scaled for small divisions), crowns 15/10/5 through `grants`, trophies and titles through `rewards`, Hall of Fame, podium. **Safe to run twice:** unique keys stop double rewards. |
| Sunday 00:10 | Queue the "results are in" pushes |

### A3.5 App changes
- **League tab:**
  - swap `sampleDivision()` for `league-board`; remove "Sample players until the League goes online"
  - keep the sample data only for offline or demo mode
- **League Run:** each round comes from `league-round`, and Check calls `league-submit`. The existing memorize → build → result screens stay. While waiting for the server, show "Checking…" with a 60-second retry (league-system.md section 13).
- **Weekly results ceremony:** shown **automatically** when there's an unseen `rewards` row for the last week. Remove the testing button "End the League week now".
- **Player cards:** real name, banner, title and trophies come from `profiles` and `rewards`. The banner is already synced by `set_look`.

### A3.6 Done when
- [ ] Two test accounts in the same division see each other's scores live.
- [ ] A 4th attempt on the same UTC day is refused.
- [ ] A modified app that sends wrong turns can't clear a round.
- [ ] Running the closing job twice gives rewards once.
- [ ] A full test week with 10 accounts ends with the right promotions, crowns, trophies and Hall of Fame.

---

## A4. Seasons

- **Every 4 weeks** the season closes after the weekly close (rules in league-plan.md and league-system.md section 8).
- **Rewards:**
  - a **monthly trophy** in the wood of the best rank reached
  - a **limited season banner**: a new picture each season, earned and not sold
  - **everyone drops one rank** (Bronze stays Bronze)
- **Season banner:**
  - Fits the new picture banners. Each season gets its own picture, e.g. "Season 3: Winter Woods". **You make the pictures** (decided 2026-11-29): 2000 × 667 WebP, like the other banners, ready before each season starts.
  - It appears in `banners.tsx` with `earnOnly: true`, like the gold wood.
- **Season results ceremony:** the weekly ceremony plus a season page showing the trophy, the banner and "New season! Everyone moves down one rank. Climb again!"
- **App:** a season name and countdown on the League tab ("Season 3 · 2 weeks left").
- **Done when:** a test season of 4 short weeks drops ranks, gives the trophy and banner once, and shows the ceremony once.

---

## A5. Push notifications

### A5.1 Setup
- **`expo-notifications`** with the Expo push service (free). It needs a development build, an Apple push key and Firebase (FCM) for Android, all set up through EAS.
- **Push tokens** go into the existing `devices` table (`push_token`, `platform`, `last_seen`).
- **Permission is asked at a good moment** (app-screens.md 4.9): after the first finished League Run, or after the 3rd Daily puzzle, with the app's own explanation first. Never on first launch.

### A5.2 Notifications
| Type | When | Who | Setting |
|---|---|---|---|
| New week | Sunday 00:00 UTC (sent at the player's local morning) | League players | "A new League week started" |
| Runs reminder | Daily, local evening | League players with runs left | "Daily runs reminder" (off by default) |
| Week ending | Saturday 20:00 UTC | Players in the promotion or relegation zone | "The week is ending soon" |
| Results | Sunday after the close | Placed players | "Weekly results are in" |
| Streak at risk | 20:00 local, not played today | Streak ≥ 3 | New: "Streak reminder" |
| Monthly gift | On renewal | Premium Plus | New: "Monthly gift" |

The four League switches already exist in Settings → Notifications; add the two new ones.

### A5.3 Sending
- **`notifications_outbox` table** (user, type, title, body, send_after, sent_at). Jobs write to it; a `send-pushes` Edge Function runs every minute and sends batches to Expo's push API.
- **Local time:** store the player's time zone (from the phone) in `accounts_private`. **Quiet hours** 22:00–08:00 local push `send_after` later.
- **Clean-up:** remove tokens Expo reports as invalid (`DeviceNotRegistered`).
- **Under 13** (decided 2026-11-29): game reminders are allowed (streak, League, results), but nothing promotional (no sales, no Premium offers). As far as known, store and child-privacy rules allow reminders about the game itself, but not marketing to children. Check the current Apple, Google and COPPA rules before launch.

### A5.4 Done when
- [ ] A test account gets each notification type once, at the right local time.
- [ ] Turning a type off in Settings stops it.
- [ ] Deleting the account deletes its tokens.

---

## A6. System screens (offline, update, maintenance)

| Screen | How |
|---|---|
| **Offline banner** | `expo-network` (or NetInfo) shows a thin wooden strip, "You're offline. Single-player still works." Hide the Workshop's buy buttons, start buttons that need the server, and the website links. |
| **Update required** | A `settings` row `min_app_version` (the table already exists). The app compares it with its own version on start and before League Runs. If it's older: "A new version is needed for the League" with an Update button to the store page. Single-player still works. |
| **Maintenance** | A `settings` row `league_maintenance = { on: true, message }`. The League tab shows "The League is being updated. Back soon." and the server functions refuse new attempts. |
| **Loading** | Wooden tray skeletons (empty trays with a soft shine) instead of spinners, on the League tab and Daily card. |
| **Error screen** | A friendly "Something went wrong" with a Restart button, using an error boundary around the app, connected to crash reporting (B1). |

**Done when:** each screen can be switched on from the database (maintenance, minimum version) or with airplane mode (offline), and turns off again by itself.

---

## A7. Moderation and the admin page

### A7.1 Reports (player side)
- **"Report this name"** on player cards (the button exists and does nothing today) opens a sheet: "Rude name", "Pretending to be someone", "Other", then Send.
- **`report_player(target, reason)`** stores the report. One report per reporter per target per week, and at most 20 reports a day per reporter.
- **Automatic step:** 3 or more reports from different players within 7 days **hides the name**. It's replaced with a generated wooden name until someone reviews it, and the player is asked to choose a new name next time they open the app.

### A7.2 Tables
```sql
create table public.reports (id bigserial primary key, reporter uuid, target uuid, reason text,
  created_at timestamptz default now(), resolved_at timestamptz, resolution text);
create table public.bans (user_id uuid primary key, reason text, until timestamptz, by_admin uuid, at timestamptz default now());
create table public.admin_log (id bigserial primary key, admin uuid, action text, target uuid, details jsonb, at timestamptz default now());
```
Admins are marked with a role in `app_metadata` (`role: 'admin'`), and only admins can use the admin functions (`is_admin()` check in each).

### A7.3 Admin page (`web/admin/`)
A small password-protected page on the website (admin sign-in with email code + role check), with:
- **Players:** search by name or email. See profile, wallet, ledger, purchases, League history, attempts and rounds.
- **Actions:** force rename, ban / unban from the League, take back a reward, grant stars, crowns or items for support cases. Everything is written to `admin_log`.
- **Reports:** a list of open reports, with "Keep name" or "Force rename".
- **Flagged attempts:** the timings per round. Reject an attempt, which recalculates the division.
- **League health:** active players this week, divisions per rank, attempts per day, flagged rate.
- **Switches:** maintenance on/off, minimum app version, monthly gift amount (the `settings` table).
- **Re-run the weekly close** for a week (safe, A3.4).

Supabase Studio covers anything rare that isn't on this page.

### A7.4 Done when
- [ ] Three reports hide a name automatically, and the player is asked to rename.
- [ ] A banned player can't start a League Run but can still play alone.
- [ ] Every admin action appears in `admin_log`.

---

## A8. Guest account cleanup

- **Why:** every first launch makes a guest account, and every sign-out makes another one. Most guests never return.
- **Daily job:** delete anonymous users (`auth.users.is_anonymous = true`) that meet **all** of these:
  - last sign-in more than **30 days** ago
  - no purchases (`purchase_events`) and no Premium
  - no League participation
- **Their cloud save is deleted with them** (cascade). That's fine, because the phone still has its own local save.
- **Keep** any guest that has a purchase. In theory there shouldn't be one, since buying needs an account, but App Store purchases made as a guest are tied to RevenueCat's anonymous ID.
- **Supabase** also limits anonymous sign-ins per IP (already set: 30 an hour).
- **Done when:** a test guest older than 30 days is removed and a recent one isn't.

---

# Part B: engineering

## B1. Crash reporting

- **Tool:** **Sentry** (`@sentry/react-native` with its Expo config plugin). It's free for a small app, works with EAS builds, and shows readable stack traces through uploaded source maps.
- **Setup:**
  - Add the plugin in `app.json`.
  - Set `SENTRY_AUTH_TOKEN` as an EAS secret so source maps upload during builds.
  - Wrap the app in `Sentry.wrap(App)`.
  - Add an **error boundary** with the friendly error screen (A6).
- **What's sent:** crashes and unhandled errors, the app version, the device model and the screen name. **No names, emails or game data.** For signed-in players, use the account ID only (no email) so a support case can be matched.
- **Server errors:** Edge Functions log to Supabase. Add Sentry to the purchase webhook and League functions too.
- **Alerts:** an email when a new kind of crash appears, or when crashes affect more than 1% of sessions.
- **Done when:** a deliberate test crash in a development build appears in Sentry with the right line of code.

## B2. Analytics

**Goal:** answer the product questions in league-system.md section 14 and pricing, without tracking people more than needed.

- **Tool: PostHog** (decided 2026-11-29, as the more beginner-friendly option).
  - Charts, funnels and return-rate tables are built by clicking, with no SQL to write.
  - It has a free tier and can be hosted in the EU.
  - An `events` table in Supabase would be cheaper, but every question would need SQL.
- **Privacy:**
  - Events use the account ID (or an anonymous install ID), never emails or names.
  - Mention it in the privacy policy, and add an "Share anonymous usage data" switch in Settings (on by default where allowed).
  - No events at all for players under 13 beyond what's needed to run the game.
  - Apple's privacy labels must list it.
- **Events:**

| Event | Properties |
|---|---|
| `app_open` | version, platform, signed_in, premium |
| `tutorial_done` | seconds |
| `game_start` / `game_end` | game (tier/level/endless/daily/league), board, stars, seconds, clues_used |
| `daily_done` | streak, stars, shield_used |
| `league_run_end` | rounds, place_after |
| `paywall_open` | from (home / league / workshop / settings) |
| `purchase` | product, store (app/play/web) |
| `workshop_buy` | item, price, currency |
| `account_created` | provider |
| `notification_opened` | type |

- **First dashboards:**
  - day-1 / day-7 / day-30 return rates
  - tutorial completion
  - free → Premium conversion and which screen led to it
  - Daily puzzle streak lengths
  - League participation per week
  - Workshop spending vs stars earned (economy balance)
- **Done when:** each event shows up once per action, with the right properties, in a test session.

## B3. Automated tests

### B3.1 Unit tests for the game rules (`jest-expo`)
Install with `npx expo install jest-expo jest @types/jest` and add a `test` script. Most valuable first:

| File | What to test |
|---|---|
| `src/game.ts` | `createRound` gives a solvable board (target reachable), `checkBoard` marks right/wrong tiles correctly for every shape (square, hex, cube, triangle, heart, flower), `transformBoard` for Mirror and Turned, `scoreStars` / `spotStars` / `echoStars` boundaries, `betterRun` tie-break, `formatTime` |
| `src/sync.ts` | `mergeSaves`: higher numbers kept, lists combined without duplicates, equipped items follow the phone, history sorted, an older save missing fields |
| `src/storage.ts` | `normalizeSave` fills missing fields from old saves |
| `src/leagueData.ts` | `weekInfo` boundaries (Saturday 23:59:59 vs Sunday 00:00 UTC), `byScore`, ends-in text |
| `src/layout.ts` | `fitBoard` never wider than the screen; boards fit small and large phones |
| `src/SignIn.tsx` | `nameProblem` rules (length, characters, blocked words) |
| `shared/` (after A3.2) | The same seed gives the same board on every run |

**Aim:** every rule in `game.ts` covered, about 60–80 small tests to start.

### B3.2 Component tests
`@testing-library/react-native` for the screens with the most logic: Paywall (buttons disabled when owned), Settings (plan line, testing section hidden in release), SignIn (step order, under-13 path), NameBanner (trophies, no banner).

### B3.3 Database tests (pgTAP)
Run `.\scripts\supabase.ps1 test db` with files in `supabase/tests/`:
- **Security rules:** a player can't read another player's private data, can't write entitlements, grants, wallets or rewards, and can't call `apply_purchase_event`.
- **Purchases:** each event type (purchase, renewal and gift, cancel, expiry, refund and gift taken back, duplicate event).
- **Daily, wallet, League (as built):** streak rule with and without shields, `buy_item` balance checks, the closing job run twice.

### B3.4 End-to-end tests (later)
**Maestro** flows on a development build: first launch and tutorial → play a 3×3 → buy a banner with test stars → sign in → test purchase → League Run. Run before each store release.

### B3.5 Done when
`npm test` runs all unit and component tests in under a minute, and the database tests pass on a fresh `db reset`.

## B4. Continuous checks (CI)

A **GitHub Actions** workflow (`.github/workflows/check.yml`) on every push and pull request:
1. `npm ci`
2. `npx tsc --noEmit`
3. `npx expo lint`
4. `npm test`
5. Database: start Supabase in the CI runner, `supabase db reset`, `supabase test db`. (CI runs Linux, so the normal Supabase CLI works there.)
6. *(Later)* `npx expo-doctor`

Optional: an EAS Build on pushes to `main` for a test build, and EAS Update for quick fixes to testers.

**Done when:** a pull request with a failing test or a type error shows a red check.

## B5. Splitting App.tsx

**Today:** `App.tsx` is about 1,400 lines and holds state for everything: the game, the save, the wallet, the account, the League, the overlays. It works, but every change touches the same file, and it's easy to break something far away.

**Target structure** (no change in behavior):
```
App.tsx                       providers + top-level screen switch (~150 lines)
src/state/useSave.ts          load/save, cloud merge, applySave
src/state/useWallet.ts        stars, crowns, shields, owned/equipped, buy* functions
src/state/useGameSession.ts   round, phase, turns, timers, check(), rotate(), clues
src/state/useLeague.ts        week, runs left, league best, endWeekNow (→ server in A3)
src/screens/GameScreen.tsx    memorize + play
src/screens/ResultScreen.tsx  result texts, result board, answer, next buttons
src/screens/TierResult.tsx    (already a separate component inside App.tsx)
src/overlays/Overlays.tsx     Paywall, SignIn, WeeklyResults, Tutorial, notice sheet
```
**How:**
- Move one piece at a time, with tests (B3) in place first.
- Each step should be a commit that's typecheck-clean and plays the same.
- Order: `useSave` → `useWallet` → `ResultScreen` → `GameScreen` → `useGameSession` → `useLeague`.

**Done when:** `App.tsx` is under 300 lines and each hook or screen has one job.

## B6. Expo Router (optional)

`AGENTS.md` recommends Expo Router. The app uses its own tab state and phases instead. Switching gives:
- real back-button behavior on Android
- links into the app, e.g. `twirlytiles://premium` from an email or notification, which A5 can use
- web URLs for the web version

**Route map if adopted:**
```
src/app/_layout.tsx            fonts, providers, theme
src/app/(tabs)/_layout.tsx     the wooden TabBar
src/app/(tabs)/index.tsx       Play
src/app/(tabs)/league.tsx      League
src/app/(tabs)/workshop.tsx    Workshop
src/app/(tabs)/me.tsx          Me
src/app/settings.tsx           Settings
src/app/game/[mode].tsx        memorize/play/result for tier, level, endless, daily, league
src/app/paywall.tsx            modal
src/app/sign-in.tsx            modal
```
**Decided 2026-11-29: adopt it.**
- Do it **after B5**, since the split makes the move mostly file shuffling.
- Do it **before A5**, so notifications can open the right screen: a streak reminder opens the Daily puzzle, and "results are in" opens the League.

---

## Suggested order

| # | Work | Why now | Size |
|---|---|---|---|
| 1 | Hide streak shields in the Workshop | Players can waste stars today | S |
| 2 | B3 unit tests for `game.ts` and `sync.ts`, plus B4 CI | A safety net before big changes | M |
| 3 | B1 crash reporting + A6 error boundary | Needed before any testers | S |
| 4 | A2 wallet on the server | Daily and League rewards depend on it | M |
| 5 | A1 Daily puzzle and streaks, shields back on | The main free-tier feature | M |
| 6 | B5 split `App.tsx` | Makes A3 much easier | M |
| 7 | A3 League backend (with A3.2 shared rules) | The Premium centerpiece | L |
| 8 | A6 system screens (version, maintenance, offline) | Needed once the League is live | S |
| 9 | A7 reports and admin page | Needed once real names are public | M |
| 10 | A5 push notifications | Retention | M |
| 11 | A4 seasons | After a few real weeks | M |
| 12 | B2 analytics | Ideally before the closed beta | S–M |
| 13 | A8 guest cleanup | Any time; small | S |
| 14 | B6 Expo Router | After B5, before A5 (move up to step 9) | M |

Section 1 of the earlier review (icon, splash, build setup, removing testing switches, the accounts with Apple, Google, RevenueCat and Stripe) runs alongside this list. It blocks the store release, not this work.

---

## Decisions (2026-11-29)

1. **Daily puzzle boards:** Classic only (A1.1).
2. **Offline Daily results:** they keep the streak if sent within 24 hours, but never count on the leaderboard (A1.3).
3. **Streak reward:** 10 stars every 7 days of streak (A1.2).
4. **Wallet import:** at most 999 stars, for the one-time move to the server only (A2.4). No other cap on wallets or earning.
5. **Under-13 notifications:** game reminders allowed, nothing promotional (A5.3).
6. **Analytics:** PostHog (B2).
7. **Expo Router:** adopt it, after B5 and before A5 (B6).
8. **Daily leaderboard:** none. The result shows the share of today's players who solved it (changed 2026-11-29).
9. **Season banners:** you make the pictures (A4).
10. **Under-13 players in the League:** allowed, with a generated name (league-system.md section 12).
11. **Daily puzzle stars:** don't go to the wallet; only the 7-day streak reward (10 stars) does (A1.1).
