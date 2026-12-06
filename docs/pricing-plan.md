# Twirly Tiles: pricing and tiers

Current plan as of 2026-11-25. Replaces the earlier draft.

## Principle

Paying buys **more to play and more ways to show off, never better scores**. Clues never work in competitive modes, and nothing sold or earned raises a league score.

## Tiers

Two tiers only: **Free** and **Premium** ($4.99, one-time purchase).

| | **Free** | **Premium**: $4.99 once |
|---|---|---|
| **Classic** boards 2×2 (warm-up), 3×3, 4×4, 5×5 (star collections) | ✓ | ✓ |
| **Daily puzzle** (to be built) | ✓ | ✓ |
| **Endless**: Survival, Classic Survival | 3 runs a day | Unlimited |
| **Shapes**: Flower, Cubes, Triangles, Honeycomb | — | ✓ |
| **Twists**: Flash, Echo, Mirror, Turned, Spot the Change | — | ✓ |
| **Weekly League** | Standings and last week's top 3, read-only | ✓ Play, ranks, rewards |
| **Carpentry Workshop** (spend earned stars and crowns) | — | ✓ |
| **Daily clue budget** | 1 clue a day | 5 clues a day |
| **Ads** | None | None |

## Price

- **$4.99** one-time, the regular price.
- **Launch week: $2.99** to collect early reviews and ratings quickly; back to $4.99 after.
- Use the stores' **automatic regional pricing** (Apple and Google suggest local prices per country).

## Daily clue budget

- Clues are **shared across all games** and **refill every day**: Free 1/day, Premium 5/day.
- Unused clues don't carry over.
- Clues work in Classic, Shapes and Twists. **Never** in the League, Endless, or the Daily puzzle leaderboard.
- Clues are not sold in the Workshop (decided).

## Free players and the League

- Free players can open the League and see **this week's standings and last week's top 3**, read-only.
- To play, they need Premium. No free trial week (decided).

## No ads

No banner, interstitial or rewarded ads in any tier. It keeps the wooden-toy feel and suits younger players.

## Not for now

- **Club / subscription:** decided 2026-11-29: **Premium Plus**, $7.99/month or $59.99/year.
  - Includes everything in Premium, 150 stars and 5 crowns every month, 8 clues a day, and the members-only Midnight Velvet wood.
  - Launch week: the first month is $3.99. No free trial.
  - See [accounts-and-payments-plan.md](accounts-and-payments-plan.md).
- **Cosmetic packs** sold for money: not for now.
- **Selling stars or crowns:** no. Both stay earn-only.

## Server costs

The League runs on a server with a monthly cost, but it's small per player: a Supabase Pro plan (about $25/month) covers thousands of active players, about $0.025 per player per month at 1,000 players. One $4.99 sale nets about $4.24 after a 15% store cut. Details in [league-system.md](league-system.md).

## Store requirements and extras

- All purchases through **Apple and Google in-app purchase** (RevenueCat to manage them).
- **Restore purchases** button (required by both stores).
- **Family Sharing** enabled for Premium.
- Apple and Google's cut: **15%** in their small-business programs (apply), otherwise 30%.
- Remove the testing switches (Premium, crowns, stars, unlock everything) before release.

## Related documents

- [league-plan.md](league-plan.md): league rewards, Carpentry Workshop items and prices.
- [league-system.md](league-system.md): the full technical plan for accounts, servers and the weekly league.
- [accounts-and-payments-plan.md](accounts-and-payments-plan.md): one account for app and web, profile fields, Premium and Premium Plus, web checkout, and how purchases reach the app.
