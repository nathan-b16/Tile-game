# Twirly Tiles: weekly league, rewards and Carpentry Workshop

Draft from planning on 2026-11-25. Nothing here is built yet. Goes together with [pricing-plan.md](pricing-plan.md).

## Principle

Rewards are **things to show off** and **ways to make the game your own**. Nothing a player earns or buys may raise a score, give more memorize time, or give extra league attempts.

## League basics (recap)

- **Weekly divisions** of about 30 players at a similar level.
- **Same boards for everyone each week**; limited attempts per day (e.g. 3).
- **Scoring:** more rounds wins; same rounds, lower total time wins (the Endless rule).
- **End of week:** top 5 move up a rank, bottom 5 move down.
- **Seasons last 4 weeks.**
- **Access:** Premium. **Week:** one global week, Sunday 00:00 UTC to Saturday 23:59:59 UTC. **Format:** League Run (see [league-system.md](league-system.md)).

## 1. Status and rank

- **Wood ranks:** Pine → Oak → Walnut → Ebony → Gold Leaf. A rank badge shows next to the player's name everywhere (leaderboards, Hall of Fame, profile).
- **Trophy shelf on the home screen:** weekly trophies replace the current shelf of games (Survival, Mirror, Honeycomb). The player's trophy collection becomes part of the home screen; a new player's shelf starts empty. Survival and Mirror stay reachable from the games drawer.
- **Titles** shown under the player's name, e.g. "Week 47 Champion", "Oak League Winner", "Ten-Week Streak".
- **Hall of Fame:** weekly winners' names engraved on a wooden plaque in the app.
- **Leaderboard podium:** the top of the league leaderboard shows **last week's top 3** (names, rank badges, trophies) above this week's standings.

## 2. Cosmetics (wooden theme)

- **Tray woods:** cherry, maple, dark walnut, ebony; **gold-inlaid** for the very top (earn-only).
- **Tile finishes:** glossy lacquer, matte chalk paint, pastel, gold-edged bevel.
- **Color sets:** includes league-only palettes, e.g. a **"Champion"** set only Gold Leaf players can earn (earn-only).

## 3. Useful items (kept out of competitive modes)

- **Clues** for Classic, Shapes and Twists. Clues stay banned in the League, Endless and the Daily leaderboard, so rewarding them doesn't affect fairness.
- **Streak shields:** protect a daily or weekly streak once.

## 4. Participation rewards: none for now

No rewards for players who don't place high (played the week, top half, most improved, weeks in a row). Decided 2026-11-25; can be revisited later.

## 5. Season rewards (every 4 weeks)

- **Monthly trophy** made in the wood of the highest rank reached that season.
- **Limited season banner,** available only that season, so players want to come back.
- **Ranks drop one level at the season reset,** so everyone has something to climb.

## 6. Carpentry Workshop (store)

A wooden workshop where players buy cosmetics directly.

- **Premium only** (part of what the $4.99 unlock buys).
- **Currencies:** stars or crowns, depending on the item.
- **Direct purchase only:** the player sees the item and its price and gets exactly that item. No random boxes.
- **Sells:** banners (100 stars), wood backgrounds (50 crowns), tile finishes (50 stars), streak shields (10 stars each, hold at most 2), tray woods (except gold-inlaid; price not set yet).
- **Not in the store for now:** regular color sets and clues.
- **Never sells league-exclusive items:** gold-inlaid tray, Champion color set, trophies, titles, season banners. These are earn-only so they keep their meaning.

### Rules that keep the store fair

1. **Spending must not undo progress.** Stars also unlock 4×4 and 5×5. Keep two numbers:
   - **Stars earned:** used for progress and unlocks, never goes down.
   - **Star wallet:** what can be spent in the Workshop.
2. **Earn-only currencies (recommended).** If stars or crowns are ever sold for real money, it must go through Apple and Google in-app purchases, and the currency can never be cashed out. Direct purchases stay acceptable even then, but earn-only is simpler and fairer.
3. **Nothing in the store affects scores** (no extra time, attempts or league clues).

## Things to avoid

- **Cash, gift cards or crypto as prizes:** with a paid league this can count as gambling or need contest licenses.
- **Physical prizes** (e.g. a real wooden puzzle): count as a contest or sweepstakes in many countries; needs official rules and region limits. Check first.
- **Pay-to-win:** anything that raises scores or gives extra league attempts.
- **Paid loot boxes / random paid rewards:** regulated in several countries. The Workshop avoids this by being direct purchase only.

## Decisions (2026-11-25)

- **Crowns are earned only from weekly league placement** in your division:

  | Place | Crowns |
  |---|---|
  | 1st | 15 |
  | 2nd | 10 |
  | 3rd | 5 |

- **Workshop prices:**

  | Item | Price |
  |---|---|
  | Banner | 100 stars |
  | Wood background | 50 crowns |
  | Tile finish | 50 stars |
  | Streak shield | 10 stars each; a player can hold at most 2 |

- **Not sold for now:** regular color sets and clues.
- **No participation rewards for now** (section 4).

- **Empty trophy shelf:** a new player's shelf stays empty until they win a trophy.

## Notes on the decisions

- **Crowns are rare by design.** With about 30 players per division, 27 of them earn no crowns in a given week. A 1st place covers a third of a wood background, so most players need several podium finishes for one. That makes wood backgrounds a real status item. If it turns out too slow, participation rewards (section 4, none for now) would be the place to add a small crown trickle.
- **Banners in the store vs. season banners:** store banners (100 stars) are regular banners. The limited season banner from section 5 stays earn-only, otherwise it stops being limited.
- **The home screen's crown counter** currently shows the best Survival round. Once crowns are a currency, it should show the crown wallet, and the Survival record moves to the Endless section of the drawer (where it's already shown).
- **Stars:** spending 100 stars on a banner comes out of the **star wallet**, never out of stars earned, so board unlocks (4×4 at 50, 5×5 at 60) are never undone.

- **Tray woods = wood backgrounds:** one item, 50 crowns. It changes the screen's wood and the trays together. Gold-inlaid stays earn-only.

## Open questions

- None right now.

## Suggested build order

1. Separate "stars earned" and "star wallet"; add a crown wallet filled by league placements (15 / 10 / 5).
2. Cosmetics system: tray woods, tile finishes, color sets as selectable options.
3. Carpentry Workshop screen (Premium only) with direct purchases.
4. League backend (see pricing-plan.md), then ranks, titles, trophies, the trophy shelf, Hall of Fame and the leaderboard podium.
5. Seasons: monthly trophy, season banner, rank drop at reset.
