# Twirly Tiles: league system — full technical plan

Draft from planning on 2026-11-25. Covers everything a working weekly league needs: accounts, backend, weekly cycle, divisions, the league game, scoring, anti-cheat, rewards, seasons, screens, notifications, admin tools, privacy, costs and rollout.

Related: [league-plan.md](league-plan.md) (rewards, Workshop, prices) and [pricing-plan.md](pricing-plan.md) (tiers).

---

## 0. Decisions (2026-11-25)

1. **Who can play the league: Premium** ($4.99 one-time). Access is one entitlement check (`can_play_league` = has Premium).
   - **Server cost check:** the league runs on the server (boards, answer checks, standings, weekly close, notifications), so it has a monthly cost that a one-time price doesn't renew. In practice it's small: a Supabase Pro plan (about $25/month) covers thousands of active players, roughly $0.025 per player per month at 1,000 players. One $4.99 sale nets about $4.24 after a 15% store cut, which covers that for over 10 years. Revisit only at very large scale.
2. **League game format: League Run** (section 5): Endless style, 3 attempts per day, best attempt counts.
3. **Week boundary: one global week in UTC, starting Sunday 00:00 UTC** and ending Saturday 23:59:59 UTC. In local time that's Saturday afternoon/evening in the Americas, Sunday morning in Europe and Africa, Sunday morning/afternoon in Asia and Australia.

---

## 1. Accounts

A league needs to know who is who across devices, so every league player needs an account.

### 1.1 Sign-in
- **Start as a guest:** the app creates an anonymous account silently on first launch. The player can play everything except the league without doing anything.
- **Upgrade to a real account** to join the league: **Sign in with Apple** (required by Apple if any other social login is offered) and **Sign in with Google**. Email + one-time code as a fallback.
- **Linking:** the anonymous account is upgraded in place, so all saved progress (stars, Workshop items) carries over.
- **One account per person:** detect and block obvious multi-accounting (same device ID creating many accounts; see 7).

### 1.2 Profile
- **Display name:** 3–16 characters, letters/numbers/spaces, unique per division at least. Run through a profanity and impersonation filter; reserved words ("admin", "twirly", "official"). One free rename per 30 days.
- **Shown with the name everywhere:** rank badge, equipped title, equipped banner.
- **No real names, photos or free-text bios** (keeps moderation and child-safety simple).
- **Country flag (optional):** opt-in only.

### 1.3 Cloud save
- Today progress lives only on the device. With accounts, the **server becomes the source of truth** for: star wallet, crowns, owned and equipped items, shields, entitlements (Premium), league history, trophies, titles.
- Local game progress (tier stars, level bests, Endless records) syncs up on sign-in and on changes; conflicts resolve by "keep the higher value" per field, never by overwriting with less.
- **Crowns and league rewards are only ever written by the server**, never by the app (otherwise they can be faked).

### 1.4 Account deletion and data export
- **Required by Apple and Google:** an in-app "Delete my account" that removes the account and personal data. League history rows are anonymized ("Deleted player"), not removed, so past standings stay consistent.
- Data export on request (GDPR).

---

## 2. Backend

### 2.1 Recommended stack
- **Supabase** (Postgres database + Auth + Edge Functions + scheduled jobs + Row Level Security). Works well with Expo, has a free tier, and relational data fits leagues well (divisions, standings, history).
- Alternative: **Firebase** (Auth + Firestore + Cloud Functions + Scheduler). Fine too; leaderboards need more manual work in Firestore.
- **Purchases/entitlements:** **RevenueCat** to handle Apple/Google purchases and tell the backend who has Premium (webhooks into the database).
- **Push notifications:** Expo Push Notifications (`expo-notifications`) via the backend.

### 2.2 Data model (tables)

| Table | Key fields | Notes |
|---|---|---|
| `profiles` | id, display_name, created_at, rank, title_id, banner_id, country, flags (banned, muted) | One row per account |
| `entitlements` | user_id, premium, league_access_until | Written by RevenueCat webhook |
| `wallets` | user_id, star_wallet, stars_earned, crowns, shields | Server-written only |
| `inventory` | user_id, item_type (wood/finish/banner/title/trophy), item_id, source (bought/earned), acquired_at | Owned items |
| `equipped` | user_id, wood, finish, banner, title | |
| `seasons` | id, starts_at, ends_at, number | 4 weeks each |
| `league_weeks` | id, season_id, starts_at, ends_at, status (open/closing/closed) | |
| `divisions` | id, week_id, rank (Pine…Gold Leaf), number, size | ~30 players |
| `division_members` | division_id, user_id, joined_at, best_rounds, best_ms, attempts_used, final_place, outcome (up/stay/down) | Standings |
| `attempts` | id, user_id, week_id, started_at, finished_at, seed, status (in_progress/finished/abandoned/rejected), rounds, ms, client_version, device_id | One row per League Run |
| `attempt_rounds` | attempt_id, round, seed, shown_at, play_started_at, submitted_at, tile_turns, correct | Per-round evidence for validation |
| `rewards` | id, user_id, week_id or season_id, type (crowns/trophy/title/banner), amount/item, granted_at | Audit trail of everything granted |
| `hall_of_fame` | week_id, rank, user_id, display_name_snapshot | Weekly winners |
| `purchases_workshop` | id, user_id, item_id, price, currency, at | Workshop spending audit |
| `reports` / `bans` | … | Moderation (section 10) |

All tables protected with Row Level Security: a player can read public standings and their own private data; **writes go through server functions only**.

---

## 3. The weekly cycle

All times UTC. The backend runs scheduled jobs.

| When | What happens |
|---|---|
| **Sunday 00:00** | New week opens. Divisions for the week are created lazily: a player is placed when they **first start a League Run** that week. |
| **During the week** | Players use up to 3 attempts per day; standings update live. |
| **Saturday 20:00** | "Last 4 hours" push notification to players in the promotion or relegation zone. |
| **Saturday 23:59:59** | Week closes: no new attempts; attempts already in progress get a short grace period (e.g. 10 minutes) to finish. |
| **Sunday 00:05** | **Closing job:** final places, promotions/relegations, rewards granted (crowns, trophies, titles), Hall of Fame written, last week's top 3 stored for the podium. Results notifications sent. |
| **Every 4th week** | Same as above **plus season close**: monthly trophies, season banners, one-rank drop for everyone, new season starts. |

### Daily attempts
- **3 attempts per UTC day**; unused attempts don't roll over.
- An attempt counts as **used the moment it starts** (prevents starting, peeking, and quitting for free).

---

## 4. Divisions and matchmaking

- **Ranks:** Pine → Oak → Walnut → Ebony → Gold Leaf. New players start in **Pine**.
- **Division size:** target **30**. A new division of a rank opens when all open divisions of that rank are full.
- **Placement:** on a player's first League Run of the week they join the first non-full division of their rank. Joining late in the week is allowed (they just have less time).
- **Small player counts (early days):** if a division has fewer than 10 members when the week closes, merge standings with the nearest division of the same rank for the reward calculation, or scale promotion slots: promote top `max(1, round(size × 0.17))`, relegate bottom same.
- **Inactive players:** players who never start a run aren't placed, so divisions aren't padded with ghosts. A placed player who stops playing still finishes in a place (likely relegation zone).

### Promotion and relegation (division of 30)
| Place | Outcome |
|---|---|
| 1–5 | Move up one rank (Gold Leaf stays Gold Leaf) |
| 6–25 | Stay |
| 26–30 | Move down one rank (Pine stays Pine) |

Ties in place (same rounds, same time to the tenth of a second) are broken by **who reached it first**.

---

## 5. The league game: "League Run"

- **Format:** Endless style. Round 1 starts easy; boards grow and memorize time shrinks each round (same idea as Survival). One wrong tile ends the run.
- **Score:** **rounds cleared**; ties broken by **lower total rebuild time** (the existing Endless rule).
- **A player's weekly score is their best attempt** of the week.
- **No clues**, no hints, no shields in the league.
- **Leave-the-app rule:** leaving the app during memorize or rebuild ends the attempt (already built for Endless).
- **Boards:** **different random boards per attempt, same rules for everyone** (same sizes and times per round). Giving everyone identical boards invites sharing answers online.
- **Weekly variety (optional):** each week can set a "theme" (e.g. hexagon week, mirror week) using existing shapes and twists, announced on Sunday.

---

## 6. Server-authoritative play (how a run is recorded)

The app can't be trusted to report its own score, so the server hands out boards and checks answers.

1. **Start:** app calls `start_attempt`. Server checks entitlement, the daily limit and that the week is open; creates an `attempts` row; returns an attempt ID.
2. **Each round:** app calls `next_round(attempt_id)`. Server generates the round's board from a **secret seed** and returns the **pattern** (tile colors + target turns) and the **scrambled start**. It records `shown_at`.
3. **Memorize → rebuild:** happens on the device as today.
4. **Submit:** app sends the final tile turns + elapsed rebuild time. Server **checks the answer itself** (it knows the target), records `play_started_at` / `submitted_at` server-side, and decides cleared or failed.
5. **Time used for scoring = server-measured time** from "round shown + memorize time" to "submission received", minus a small allowance for network delay. The device's own clock is only used for display.
6. **End:** failed round or leaving the app → attempt finished; best score updated if better.

Because the server generates the target and checks it, a modified app can't claim a cleared round it didn't solve.

---

## 7. Anti-cheat

| Risk | Defense |
|---|---|
| Faked scores | Server generates boards and checks answers (section 6) |
| Faked times | Server-side timestamps; reject rebuilds faster than humanly possible (e.g. < 0.3 s per tile turned) |
| Screenshots / screen recording | Leave-the-app ends the attempt; optional: block screen capture during league rounds on Android (`expo-screen-capture`), detect screenshots on iOS and end the attempt |
| Bots / automation | Plausibility checks (perfectly constant timings, inhuman speed across many rounds), rate limits on all calls |
| Modified apps | **App Attest** (iOS) and **Play Integrity** (Android) tokens on `start_attempt`; minimum app version enforced |
| Multiple accounts | One league entry per device ID; flag clusters of accounts on one device |
| Collusion / boosting | Low impact (no head-to-head), but watch sudden rank jumps |
| Exploits found later | Every attempt and round is stored, so results can be recalculated and rewards revoked |

Suspicious attempts are **flagged for review, not auto-banned**; clear cases (impossible times) are auto-rejected.

---

## 8. Rewards (server-granted)

From [league-plan.md](league-plan.md):

| Event | Reward |
|---|---|
| 1st in division | **15 crowns** + gold trophy + title ("Week 47 Champion") + Hall of Fame |
| 2nd | **10 crowns** + silver trophy |
| 3rd | **5 crowns** + bronze trophy |
| Top 5 | Promotion to the next rank |
| Gold Leaf division winner | Eligible for earn-only items (gold-inlaid wood, Champion color set) |
| End of season (4 weeks) | Monthly trophy in the wood of the highest rank reached, limited season banner, rank drops one level |

- Every grant is written to `rewards` (audit trail) by the closing job, and shown to the player on their next app open ("Your weekly results" screen).
- **Trophies** go on the home-screen trophy shelf (empty until the first one).
- **Last week's top 3** of the player's division are shown at the top of the league leaderboard (podium).
- **Hall of Fame:** a wooden plaque listing weekly winners; show the Gold Leaf winners globally plus the winner of the player's own division.
- Participation rewards: none for now (decided).

---

## 9. Screens (app side)

1. **League home:** current rank badge, division standings (place, name, rank badge, rounds, time), **last week's podium** at the top, attempts left today, time left in the week, "Start League Run" button, promotion/relegation zones highlighted.
2. **League Run:** the game (memorize → rebuild), round counter, total time, no clues.
3. **Run result:** rounds, total time, new best?, current place.
4. **Weekly results** (shown once after the week closes): final place, promoted/stayed/relegated, rewards earned (crowns, trophy, title) with a small ceremony.
5. **Season results** (every 4 weeks): monthly trophy, season banner, rank drop.
6. **Hall of Fame:** wooden plaque by week.
7. **Profile:** display name, rank, titles (choose which to show), banner, trophies, league history.
8. **Sign-in / account:** upgrade guest → Apple/Google, rename, delete account.
9. **Trophy shelf** on the home screen (empty state already built).
10. **Locked state** for players without league access: what the league is, the podium preview, and the upgrade button.

---

## 10. Moderation and admin tools

An internal admin page (Supabase dashboard + a small web page) to:
- Search players; view attempts and round evidence.
- Ban / unban (ban = removed from league, rewards revoked), force rename.
- Review flagged attempts; reject an attempt and recalculate a division.
- Re-run a week's closing job if something failed (closing must be **idempotent**: running twice never grants twice).
- Grant or revoke items manually (support cases), all logged.
- See health metrics: active players, divisions per rank, attempts per day, flagged rate.

Player-side: "Report name" on any leaderboard row.

---

## 11. Notifications

Opt-in push notifications (ask at a good moment, e.g. after the first League Run):
- **Sunday:** "A new league week has started."
- **Daily (optional):** "You have 3 League Runs today."
- **Saturday 20:00 UTC:** "4 hours left. You're in the promotion zone!" / "…in danger of moving down."
- **Sunday after close:** "Your weekly results are in."
- Respect quiet hours (player's local time) and an in-app on/off per type.

---

## 12. Privacy, safety and store rules

- **Privacy policy** describing account data, league data, analytics, push tokens; data deletion route.
- **Kids:** if the app targets children, accounts, public names and leaderboards fall under COPPA (US) / GDPR-K (EU). **Decided 2026-11-29: under-13 players can join the League with an auto-generated name** (they can't choose or change it; already enforced by `complete_profile` and `set_display_name`). Check the current COPPA / GDPR-K rules before launch.
- **Apple:** Sign in with Apple required if Google sign-in is offered; in-app account deletion required; all digital purchases via in-app purchase.
- **No cash or gift-card prizes**; rewards are cosmetic (see league-plan.md).
- **Workshop stays direct-purchase only** (no random boxes).

---

## 13. Reliability and edge cases

- **Offline:** the league needs a connection; show "League needs internet" instead of failing mid-run. A run that loses connection mid-round: allow the submission to retry for up to 60 seconds; otherwise the round counts as failed.
- **App killed mid-run:** attempt becomes `abandoned` after a timeout; it still counts as used.
- **Clock changes on the device:** irrelevant, the server measures time.
- **Week rollover during a run:** the run belongs to the week it started in; grace period covers finishing.
- **Server downtime during the week:** extend the week or add a bonus attempt (admin tool).
- **Version updates:** old app versions blocked from the league after a rules change (minimum version check).
- **Time zones:** show "ends in 2 days 5 hours", never a clock time that confuses regions.

---

## 14. Analytics to watch

- Daily / weekly active league players; % of eligible players who join.
- Attempts per player per day; completion vs abandon rate.
- Promotion/relegation balance per rank (are ranks filling up or emptying?).
- Average rounds reached per rank (difficulty tuning).
- Crowns earned vs spent; Workshop items bought.
- Conversion: free → Premium after seeing the league.

---

## 15. Costs (rough)

- **Supabase:** free tier for development and a small beta; the Pro plan (about $25/month) covers thousands of active players. Costs grow with database size and function calls.
- **RevenueCat:** free up to a revenue threshold, then a small percentage.
- **Expo push notifications:** free.
- **App Store / Google Play:** 15% (small business programs) to 30% of purchases.

---

## 16. Build plan (phases)

1. **Accounts and cloud save:** Supabase project, guest accounts, Apple/Google sign-in, profiles, cloud sync of the current local save, account deletion.
2. **Entitlements:** RevenueCat, Premium, `can_play_league` check.
3. **League core:** weeks, divisions, server-generated League Runs (section 6), daily attempts, live standings, League home + Run + Result screens.
4. **Weekly close:** closing job, promotions/relegations, crowns and trophies, weekly results screen, podium, Hall of Fame.
5. **Anti-cheat hardening:** plausibility checks, App Attest / Play Integrity, flag review in admin.
6. **Seasons:** 4-week seasons, monthly trophy, season banner, rank drop.
7. **Notifications and polish:** pushes, profile, titles, reporting.
8. **Closed beta** (friends/testers) for 2–4 weeks with real weekly cycles, then public launch.

---

## 17. Already built in the app (2026-11-25)

- Endless rules: rounds + total rebuild time, leave-the-app ends the run.
- Local save (stars, records, wallets, owned/equipped items).
- Star wallet separate from stars earned; crown wallet (empty until the league exists).
- Carpentry Workshop (Premium-only) with wood backgrounds (incl. Weathered Teal painted planks), tile finishes, banners, streak shields; gold-inlaid wood marked earn-only.
- Empty trophy shelf on the home screen.
- Testing switches for Premium and currencies (remove before release).
