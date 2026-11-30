# Twirly Tiles: the League backend (everything it needs)

Written 2026-12-01 after reading the whole project. This is the **one place to build from**. The rules and reasons are in [league-system.md](league-system.md), the build notes in [roadmap-features-and-engineering.md](roadmap-features-and-engineering.md) (A3, A4, A2) and the Cup in [tournament-plan.md](tournament-plan.md). This file gathers them, brings them up to date (Bronze / Silver / Gold, the cloud Supabase project) and adds what they missed.

---

## Status (2026-12-01): built

Steps 1–6 of section 13, plus the season close, are built and tested on the local Supabase. **All sample players and sample data are gone from the app** (`leagueData.ts`, the sample Cup in `cup.ts` / `CupTab.tsx`, the "End the League week now", rank and Cup buttons in Settings → Testing).

| Part | Where |
|---|---|
| Shared rules (week numbers, League boards, move-up/down sizes) | `src/leagueRules.ts`, copied to `supabase/functions/_shared/` by `npm run sync-shared` |
| Tables, permissions, run functions, weekly and season close, schedules | `supabase/migrations/20261201010000_league.sql` |
| Boards and answer checks | Edge Function `supabase/functions/league` (needs the secret `LEAGUE_SECRET`) |
| App: board, live standings, runs, results ceremony | `src/leagueClient.ts`, `src/League.tsx`, `App.tsx` |
| Tests | `supabase/tests/league.test.sql` (33 database tests), `src/__tests__/league.test.ts` |

**Decisions made while building:**
- **No bots** (decided 2026-12-01). Small divisions move fewer players instead: about one in six, at least one up (`zoneSizes`, the same rule in the app and the database).
- Only players who cleared at least one round can move up or win crowns and trophies.
- Weeks close every hour from 10 minutes after the end (`league_close_due`), so a missed run catches up by itself. Runs nobody touched for 10 minutes end by themselves.
- Leaving the app, going home or starting a new run ends the run on the server; rounds cleared still count.
- Time: the phone's rebuild time, but never less than the server's clock allows (minus 4 s for the tile animation and the network). Faster than 0.3 s per tile that needed turning: the round is rejected and the run ends.
- The season close gives a monthly trophy in the best rank reached and moves everyone down one rank. Season banners wait for the pictures.
- Weekly crowns come through `grants` (source `league_week`); the ceremony shows them, not the gift message.
- Deleting an account removes the player from standings; the Hall of Fame keeps the name.

**Not built yet:** the Champions' Cup (step 9), push notifications, App Attest / Play Integrity, the admin page (reports, bans, re-running a close), the wallet on the server (A2).

**To put it on the cloud project:** see section 14.

---

## 1. Where things stand (before building)

| Part | State |
|---|---|
| League screens (board, run, result, weekly ceremony, Hall of Fame, player cards, Rules) | Built, on **sample data** (`src/leagueData.ts`, `sampleDivision`) |
| Champions' Cup screens | Built, on sample data (`src/cup.ts`, `src/CupTab.tsx`) |
| Ranks | **Bronze → Silver → Gold** in the app. `profiles.rank` defaults to `Bronze` (migration `20261201000000_rank_names.sql`) |
| Accounts, guest → account, Premium (`entitlements`), `grants`, `streaks`, `daily_*` | Built and applied to the cloud project |
| Server functions | `daily`, `revenuecat-webhook`, `test-purchase`. **None for the League** |
| League tables, run checking, weekly close, Realtime standings | **Not built** |
| Shared game rules for the server | `src/game.ts` and `src/daily.ts` are copied to `supabase/functions/_shared/` with `npm run sync-shared`. `createRound(def, seed)` already builds the same board from the same seed |

**What this document builds:** everything in the "Not built" row.

---

## 2. The big picture

```
 Phone                         Supabase (cloud)
 ─────                         ────────────────
 League tab  ── league-board ─▶ Edge Function ─▶ reads divisions (Realtime for live standings)
 Start run   ── league-start ─▶ Edge Function ─▶ checks Premium, limits, places in a division
 Each round  ── league-round ─▶ Edge Function ─▶ makes the board from a secret seed
 Check       ── league-submit ▶ Edge Function ─▶ checks the answer, times it, scores it
 App goes to background ─ league-abandon ─▶ ends the run

                               pg_cron (database clock)
                               Sunday 00:00  open the week
                               every 5 min   close stale runs
                               Sunday 00:05  close last week: places, ranks, rewards
```

No separate server is needed. The database, the functions and the scheduled jobs are all inside the one Supabase project.

---

## 3. Rules to build (decided)

All in league-system.md. The short version:

- **Who plays:** Premium **and** a signed-in account (a guest can only watch).
- **Week:** one global week in UTC, Sunday 00:00 to Saturday 23:59:59.
- **League Run:** Survival style, **3 runs per UTC day**, a run counts as used when it **starts**, no clues, leaving the app ends it, **best run of the week counts**.
- **Score:** rounds cleared; ties broken by the lower total rebuild time; if still tied, whoever got there first.
- **Divisions:** 30 players, ranks Bronze / Silver / Gold, everyone starts in Bronze.
- **Weekly outcome:** top 5 move up (Gold stays Gold), bottom 5 move down (Bronze stays Bronze), the rest stay.
- **Rewards:** 1st 15 crowns, 2nd 10, 3rd 5, plus a trophy for the top 3, a "Week N Champion" title for 1st, and the Hall of Fame. No participation rewards.
- **Seasons:** every 4 weeks, a monthly trophy, a limited banner, everyone drops one rank.
- **Under-13s** can play, with a generated name.

---

## 4. Database

One new migration, for example `20261201010000_league.sql`. The tables, in the same shape as roadmap A3.1:

| Table | Holds |
|---|---|
| `seasons` | number, starts_at, ends_at |
| `league_weeks` | id like `2026-W48` (the same ids as `weekInfo()`), season, starts/ends, status open / closing / closed |
| `divisions` | week, rank, number, size. Unique on (week, rank, number) |
| `division_members` | division, user, best_rounds, best_ms, best_at, final_place, outcome |
| `attempts` | user, week, UTC day, status, rounds, total_ms, **secret seed**, started/finished, app version, device id, flags |
| `attempt_rounds` | attempt, round, shown_at, memorize_ms, submitted_at, turns, correct, rebuild_ms |
| `rewards` | user, week or season, kind, amount or item. **Unique on (user, week, kind)**, so the closing job can't pay twice |
| `hall_of_fame` | week, rank, division, user, name snapshot |
| `cup_*` | see section 9 |

**Things the older documents didn't say, and that already hurt once:**
- **Grants.** On the cloud project the app's roles get no table access automatically (this broke sign-in on 2026-11-30, fixed by `20261130010000_table_grants.sql`). Every new table needs explicit `grant`s: `select` on what players may read, nothing on the rest.
- **Row Level Security** on every table. Players read public standings and their own rows. **All writes go through functions** (`security definer`), never from the app.
- **Indexes** on `division_members (division_id, best_rounds desc, best_ms)` and `attempts (user_id, utc_day)`, so the board and the daily limit stay fast.
- **Names on the board** come from `profiles.display_name`. Deleted accounts show as "Deleted player" (the existing `delete_my_account` has to be checked against the new tables, so a deletion doesn't break past standings).

---

## 5. Server functions

Same pattern as the working `daily` function (a secret in the function settings, the shared rules in `_shared/`).

| Function | What it does |
|---|---|
| `league-start` | Checks sign-in, Premium, the week is open, fewer than 3 runs today, and the minimum app version. Places the player in a division on their **first run of the week** (the first non-full division of their rank). Creates the `attempts` row with a secret seed. Returns the attempt id. |
| `league-round` | Builds round *n* from `seed + n` with `survivalDef(n, 'league')`. Records `shown_at`. Returns the pattern and the scrambled start, never the answer. |
| `league-submit` | Takes the turns. Uses **the server's clock** for `submitted_at`. Checks the board. Rebuild time = submitted − (shown + memorize time) minus a network allowance (about 300 ms). Right: next round. Wrong: the run ends and the best score updates if it's better. |
| `league-abandon` | Called when the app goes to the background. Ends the run (it still counts as used). |
| `league-board` | The player's division standings plus last week's top 3. |

**Secrets to set:** a `LEAGUE_SECRET` for the seeds (like `DAILY_SECRET`). Never in the app.

**Plausibility checks** inside `league-submit`: reject a rebuild faster than 0.3 s per tile turned; flag perfectly steady timings; store the device id. Flag for review, auto-reject only the impossible. App Attest and Play Integrity come later (section 11).

---

## 6. Scheduled jobs (pg_cron)

`pg_cron` is already on (it runs the yearly gifts).

| When (UTC) | Job |
|---|---|
| Sunday 00:00 | Open the new `league_weeks` row. Every 4th week, also the new season |
| Every 5 minutes | Mark runs `in_progress` for over 10 minutes as `abandoned` |
| Saturday 20:00 | Queue the "4 hours left" notifications (later, with push) |
| Sunday 00:05 | **Close last week** (below) |

**The weekly close**, one database transaction, **safe to run twice**:
1. Mark the week `closing`.
2. Rank every division (rounds, then time, then who got there first). Write `final_place` and `outcome`.
3. Apply promotions and relegations to `profiles.rank`.
4. Pay crowns 15 / 10 / 5 through `grants`, and write trophies and titles to `rewards` (the unique key stops doubles).
5. Write the Hall of Fame, and store last week's top 3 per division.
6. Mark the week `closed`.
7. Every 4th week: the season steps (monthly trophy, banner, everyone drops one rank).

A **test button for the admin** runs the same function on a short test week, replacing today's "End the League week now".

---

## 7. Filling the board while it's small

The biggest problem a new League has: at launch there are few players, and a division of 3 is no fun.

- **Rule from league-system.md section 4:** under 10 members when the week closes, scale the promotion and relegation slots (`max(1, round(size × 0.17))`).
- **Recommended addition, to decide:** **fill each division with bots** (clearly named like players, scores drawn from a plausible range, replaced one by one as real players join). It keeps the board alive, and it's what the sample data already imitates.
  - **Needs a decision:** labelling them as bots or not. Hiding it can feel dishonest, and app stores don't like fake users, so the safer choice is a small "Includes sample players" note until the League is big.
  - Bots never earn trophies, titles or crowns, and are never counted in the Hall of Fame.

---

## 8. App changes

- **League tab:** `league-board` instead of `sampleDivision`. Realtime on `division_members` for live standings. Keep the sample data only for the offline or demo state.
- **Starting a run:** `league-start`, then each round from `league-round`, and Check calls `league-submit`. Show "Checking…" while waiting, and retry for 60 seconds before counting the round as failed (league-system.md section 13).
- **Weekly results:** shown automatically when there's an unseen `rewards` row. Remove the testing button.
- **Rank and title:** read from `profiles`, not only from the phone's save. Today the rank lives in the local save and in `sync.ts`; once the server owns it, the server wins.
- **Offline:** "The League needs internet" instead of a broken run.
- **Remove:** the testing rows in Settings (rank cycling, End the week, Join the Cup).

---

## 9. The Champions' Cup (after the weekly League works)

From tournament-plan.md. The backend needs:
- **Qualifying:** at each second weekly close, the top 4 of every Gold division are entered (3 divisions × 4 = 12; fewer players means byes, under 4 players no Cup).
- **Tables:** `cups`, `cup_entries`, `cup_matches`, `cup_runs` (a run per match, same checked-run machinery as the League with `survivalDef(n, 'cup')`).
- **Deathmatch:** both players get the **same boards**, one run each until the first mistake. Most rounds wins, then the faster total time. They play at different times, so there's a deadline per round.
- **Rounds on a schedule** with cron, the winner gets 15 crowns, the Cup trophy and a title, and the Hall of Fame shows the Cup winners.
- **Premium only.**

---

## 10. Other things the League needs

| Need | Notes |
|---|---|
| **Wallet on the server (A2)** | Crowns already arrive through `grants`, so the League **can be built first**. The phone's own crown and star wallet stays an interim until A2, so crown spending isn't safe from cheating yet |
| **Push notifications (A5)** | Week start, 4 hours left, results are in. Needs `expo-notifications` and a development build |
| **Reports and admin page (A7)** | "Report name" on a row, a page to ban, rename, reject a run and re-run a close. Needed once real names are public |
| **Name checks** | Already in the app (`nameProblem`). Add the same check on the server in `complete_profile` and `set_display_name`, which is the place that counts |
| **Minimum app version (A6)** | So a rules change can block old versions |
| **System screens** | "League needs internet", maintenance |
| **Privacy and terms** | Add League data, the bots note and the under-13 rule to the privacy page |

---

## 11. Anti-cheat, in order

1. **Done by design:** the server makes the boards and checks the answers, and measures the time itself.
2. **With the functions:** plausibility checks, a device id on every run, the daily limit, rate limits.
3. **Later:** App Attest (iOS) and Play Integrity (Android), the ban and review tools, recalculating a division after a bad run is rejected. **Every run and round is stored**, so rewards can be revoked.

---

## 12. Testing

- **Database tests** (like `supabase/tests/daily_and_purchases.test.sql`): the daily limit, only one placement per week, a closed week refuses runs, the close gives rewards once even if run twice, promotions and relegations at the ends, ties.
- **Function tests:** a wrong answer can't clear a round, a too-fast rebuild is rejected, a guest or free player is refused.
- **Unit tests:** `survivalDef` and the seed produce the same board on both sides (the shared-copy check already enforces the copies match).
- **A test week:** 10 test accounts play a short week; the right ranks, crowns, trophies and Hall of Fame come out.

---

## 13. Building it, step by step

| # | Step | Done when |
|---|---|---|
| 1 | The migration (tables, grants, RLS, indexes) + database tests | Tests pass on a fresh project |
| 2 | `league-start`, `league-round`, `league-submit`, `league-abandon` | A test account plays a full run; a wrong turn can't clear a round |
| 3 | `league-board` + the League tab reads it (sample data kept as the fallback) | Two accounts see each other's scores live |
| 4 | The weekly close job + the admin test button | A test week ends with the right outcome, and running it twice pays once |
| 5 | The results ceremony reads `rewards`; remove the testing buttons | The ceremony appears once after a real close |
| 6 | Bots or scaled slots for small divisions (decision in section 7) | A division of 3 real players still ends sensibly |
| 7 | Hardening: the plausibility checks, device ids, then App Attest / Play Integrity | Impossible times are rejected |
| 8 | Seasons (A4) | A test season drops ranks and gives the trophy once |
| 9 | The Champions' Cup | A test Cup with 12 accounts finishes |
| 10 | Closed beta: 2–4 real weeks with friends | The weekly cycle runs without help |

Steps 1–5 are the **minimum for a working League**. Roughly 2 weeks of work (size L in the roadmap).

---

## 14. Deploying

1. **Database:** in the cloud **SQL Editor → New query**, paste `supabase/migrations/20261201010000_league.sql` and **Run** (after `20261201000000_rank_names.sql`). `scripts/all-migrations.sql` has every migration for a fresh project.
2. **Function secret:** dashboard → **Edge Functions → Secrets**: add `LEAGUE_SECRET` (a long random value, different from the local one). The Daily puzzle needs `DAILY_SECRET` the same way.
3. **Deploy the function** (Docker runs the Supabase tool; the token stays on your computer):
   - dashboard → **Account → Access Tokens** → create a token
   - in PowerShell: `$env:SUPABASE_ACCESS_TOKEN = "<token>"`
   - `.\scripts\supabase.ps1 functions deploy league --project-ref <project ref> --no-verify-jwt` (and the same for `daily`)
4. Keep `ALLOW_TEST_PURCHASES` **unset** in production (see the AWS plan).
5. Run the database tests and `npm run check` before every deploy.

---

## 15. Cost and limits

- Supabase Free is enough for development and a small beta. Pro (about $25 a month) covers thousands of active players. A League with 10,000 active players is still a light load for Postgres, mostly small reads and a few writes per run.
- Free projects pause after a week without use. Keep it active, or upgrade, before a beta.
- Realtime has a connection cap on the free plan, so use it only on the League board.
- Check the current Supabase pricing page before relying on these numbers.

---

## 16. Decisions for you

1. **Bots or scaled slots** for small divisions (section 7), and whether to label them.
2. **Build order:** the weekly League first (steps 1–5), then the wallet on the server (A2), or the wallet first? The League can go first, since crowns already move through `grants`.
3. **How early to open the beta:** the League needs a few real weeks to prove it works, so the earlier the backend is ready, the earlier the store release can follow.
4. **AWS or not for the website, domain and email** ([aws-launch-plan.md](aws-launch-plan.md) versus Cloudflare, Vercel and Resend). The League backend doesn't depend on that choice.
