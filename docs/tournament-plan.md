# Twirly Tiles: the Champions' Cup (knockout)

Plan from 2026-11-29, with the decisions made the same day. Builds on [league-plan.md](league-plan.md) (ranks, divisions, rewards) and [league-system.md](league-system.md) (weekly cycle, server-checked runs, anti-cheat).

**Status (2026-11-29):** built in the app with **sample players** (src/cup.ts, src/CupTab.tsx, League → Cup). Settings → Testing → *Join the Champions' Cup* puts you in a test Cup where every round opens at once, so the whole Cup can be played through. Qualifying, the server checks (section 9) and real opponents come with the League backend.

**The idea:** every two weeks, the **12 best Gold Leaf players** meet in a **knockout cup**. They're paired against each other round by round; the winner of each match goes on and the loser is out, until one champion is left.

---

## Decisions (2026-11-29)

| Question | Decision |
|---|---|
| Name | **Champions' Cup** |
| Who qualifies | **Only Gold Leaf**: the **top 4 of each Gold Leaf division** (3 divisions × 4 = 12), marked by a blue line in This week |
| How often | **Every two weeks** |
| Match format | **Deathmatch** (changed later on 2026-11-29; replaces "best of 3 boards"): each player plays one run of boards until their first mistake; most rounds wins, then the faster total time |
| Boards | Starts at **3×3, 10 s to look, mixed colors**, and **grows every 5 boards cleared**: 3×4 → 4×4 (+5 s) → 4×5 → 5×5 (+5 s), then stays 5×5, with no end; **the Final: a 16-hexagon Honeycomb, 15 s to look** |
| Hall of Fame | The champion **shares the League's Hall of Fame** list, marked with the cup |
| Trophy picture | An **original drawing** made for Twirly Tiles (`src/ChampionsCup.tsx`), replacing the picture from another website |
| 3rd-place match | **Yes** |
| Live matches | **No**: players play apart, on the same boards |
| Rewards | **The winner only:** 15 crowns, the special Champions' Cup trophy and a title. Nothing for the others, for now |
| Who can play | **Premium only** |

---

## 1. Who gets in

- **The top 4 of each Gold Leaf division** (decided 2026-11-29). The League tab's This week list shows a **blue line under 4th place**: "Top 4 enter the Champions' Cup". Gold Leaf has no "move up" line, since there's no rank above it.
- With 3 Gold Leaf divisions that's exactly 12. With more divisions, the 12 best of those top-4 players get in; with fewer, the places left go to the next best Gold Leaf players.
- **"Best"** uses the League score: each player's best League Run over the two weeks, with most rounds first, then the fastest time.
- **Seeds 1–12** follow that order, so the strongest players meet late.
- **If a qualifier doesn't confirm in time** (section 4), the 13th best takes their place, then the 14th, and so on.
- **Fewer than 12 Gold Leaf players** (early days): the Cup is played with as many as there are, with more byes. Below 4 players there's no Cup that time.

---

## 2. The bracket

12 isn't a power of 2, so seeds 1–4 skip the first round (a "bye"):

```
Round 1 (8 players)      Quarter-finals            Semi-finals        Final
 Seed 5  ─┐
          ├─ winner ─┐
 Seed 12 ─┘          ├─ vs Seed 4 ─┐
 Seed 8  ─┐          │             │
          ├─ winner ─┘             ├─ winner ─┐
 Seed 9  ─┘                        │          │
                     Seed 1 vs ... ┘          ├─ Champion
 Seed 6  ─┐                                   │
          ├─ winner ─ vs Seed 3 ─┐            │
 Seed 11 ─┘                      ├─ winner ───┘
 Seed 7  ─┐                      │
          ├─ winner ─ vs Seed 2 ─┘
 Seed 10 ─┘                       (semi-final losers → 3rd-place match)
```

- **Round 1:** 5 v 12, 6 v 11, 7 v 10, 8 v 9
- **Quarter-finals:**
  - 1 v winner of 8/9
  - 4 v winner of 5/12
  - 3 v winner of 6/11
  - 2 v winner of 7/10
- **Semi-finals:** (1 side) v (4 side), (2 side) v (3 side)
- **Final** and **3rd-place match**
- 12 matches in all.

---

## 3. A match: deathmatch

Each player plays **one run**, like Endless: board after board until their **first mistake**. The two players play **apart, on exactly the same boards in the same order**: the server makes board *n* of the match from a secret seed, as it does for the Daily puzzle.

- **Who wins:**
  - the player who **clears more boards** wins
  - with the same number cleared, the **faster total time** wins: the rebuild time of every cleared board added up, measured by the server and shown as a running timer while playing
  - if both are still equal to the tenth of a second, it goes to whoever played first
- **No end:** the run goes on as long as the player keeps getting every tile right.
- **One run each.** Opening the match starts it; leaving the app ends it at the current board (the League rule). No clues, no shields.
- **Each player sees the other's result only after finishing their own run**, so nobody knows what score they have to beat.

**The boards:**

| Match | Every board of the run |
|---|---|
| Round 1, quarter-finals, semi-finals, 3rd-place match | **Growing boards, mixed colors**: each board in a different color set from the game's color schemes, in the same order for both players. The board grows one step every **5 boards cleared** (table below) |
| **Final** | **Honeycomb of 16 hexagons** (rows of 5, 6, 5), matching edges, **15 seconds to look** |

**How the boards grow** (decided 2026-11-29; `CUP_STEPS` in src/levels.ts):

| Boards | Size | Time to look |
|---|---|---|
| 1–5 | 3×3 | 10 s |
| 6–10 | 3×4 | 10 s |
| 11–15 | 4×4 | 15 s (+5 s) |
| 16–20 | 4×5 | 15 s |
| 21 on | 5×5 | 20 s (+5 s), stays 5×5 |

Each new square size adds 5 seconds to look. The Final stays the 16-hexagon Honeycomb on every board. Once at 5×5 it gets hard only because one mistake ends it and the timer keeps counting. A run can't stop early, so the deadlines in section 4 give each player time for a long run.

---

### The sample players (until the League is online)

The bracket is filled with sample Gold Leaf players. They play the same rules as you:
- **Growing boards:** each board is a little more likely to end their run as the board grows, from under 1% on 3×3 for the best players to about 4% on 5×5, and about 3 times that for the weakest. The Honeycomb Final is 2.5 times harder.
- **Time:** about 0.4–1 second a tile to rebuild, so bigger boards take longer, and better players are faster.
- **Results:** the best average about 30 boards a run and the weakest about 19; in the Final, about 18 and 8.
- **No-shows:** about 6% of them don't play a match in time (Round 1 to the semi-finals), so walkovers and byes happen.
- Some long-time Gold Leaf players carry a Champions' Cup trophy from an earlier Cup.

---

## 4. When it happens (every two weeks)

The League keeps its weekly rhythm. Every second League week ends with a Cup:

| When (UTC) | What |
|---|---|
| League weeks 1 and 2 | Gold Leaf players play the League as usual; their best run over the two weeks counts for the Cup |
| Sunday 00:05 (after week 2 closes) | The 12 are chosen and seeded. They're told: "You made the Champions' Cup! Seed 5 of 12". **Confirm within 24 hours** or the next player takes the place |
| Sunday – Monday | **Round 1** (8 players), 48 hours |
| Tuesday – Wednesday | **Quarter-finals**, 48 hours |
| Thursday – Friday | **Semi-finals**, 48 hours |
| Saturday 00:00 – 23:00 | **Final** and **3rd-place match**, 23 hours: they close **exactly 1 hour before the Cup is over** (decided 2026-11-29), leaving an hour to settle the results |
| Next Sunday 00:05 | The champion is crowned in the weekly results ceremony |

- The Cup runs **during the next League week**; players play both, and they don't interfere.
- **Every round has a live timer above it** in the bracket ("Starts in …", "Ends in 1 d 04:12:09", "Finished").
- **Not playing in time loses the match** (a walkover, "W/O"), even against an opponent who cleared 0 boards.
- **If neither player plays, nobody goes through.** The player waiting in the next round then has no opponent.
- **The defense rule (decided 2026-11-29):** a player who has no opponent when the round's time is up goes through to the next round on their own (a "bye"). It also covers later rounds: with no opponent in the quarter-finals either, the player goes on again when that round ends.
- So the Cup's own week is also League week 1 of the next two-week cycle.

---

## 5. Rewards (the winner only)

| | Reward |
|---|---|
| **Champion** | **15 crowns**, the **Champions' Cup trophy**, the title **"Champions' Cup Winner"** and a place in the League's Hall of Fame, marked with the cup (shared list, decided) |
| Everyone else | Nothing, for now |

- **The Champions' Cup trophy** is a special trophy drawn for Twirly Tiles: a gold cup with the game's four-color tile as its emblem, on a two-step wooden base with a gold name plate.
  - In the app it's the `ChampionsCupTrophy` component (`src/ChampionsCup.tsx`), drawn in code so it's sharp at any size. The same drawing is saved as `assets/trophies/champions-cup.svg` for the website.
  - It's original, so there are no copyright worries. `assets/trophies/LICENSES.md` records it.
  - It sits on the trophy shelf next to weekly trophies but looks different, so it stands out.
  - Trophies get a new kind: `kind: 'cup'` (today `'weekly' | 'monthly'`).
- **The title** includes the date, e.g. "Champions' Cup Winner, Dec 2026", so each win is its own title in the Titles list.
- **The server gives** the crowns, trophy and title, as it does League rewards: crowns through `grants`, everything recorded in `rewards`, and given once only.

---

## 6. Who can play

- **Premium only** (like the League). A qualifier whose Premium has ended since keeps their place for that Cup.
- **Under-13 players** play with their generated names (decided for the League).
- **Banned players** are skipped.

---

## 7. What players see (app)

- **League tab → "Champions' Cup"** next to This week / Hall of Fame / Rules:
  - **Round 1** on top: four matches in a grid, each saying which top seed its winner meets
  - **the bracket**, two sides of **4 players each** (the quarter-finals), each side joining into its semi-final, with the **Final in the middle** under the Cup trophy and the 3rd-place match under it; it scrolls sideways on a phone
  - a **timer above every round**; winners get a ✓, walkovers show "W/O" / "bye", players who didn't play "no show"
  - between Cups: "Next Champions' Cup in 9 days. The top 4 of each Gold Leaf division qualify."
  - below Gold Leaf: the bracket to watch, plus "Reach Gold Leaf to play for the Champions' Cup"
- **For a qualifier:**
  - Sunday ceremony: "You made the Champions' Cup! Seed 5 of 12", with a **Confirm** button
  - at the top of the League tab: "Quarter-final vs MapleOwl12 · 31 h left — Play your run"
- **Match screen (the run):**
  - the board number ("Board 7"), a running timer of your total time, and the board's colors changing each board (the Final: the 16-hexagon Honeycomb)
  - after your run: "You cleared 12 boards in 2:41.3", then "Waiting for MapleOwl12" until they've played
  - when both have played: the two results side by side and who goes on ("MapleOwl12 cleared 10. You win!")
- **The champion's ceremony** (Sunday): the Champions' Cup trophy picture, "+15 crowns", the new title with a **Wear it** button, then the trophy on the Home shelf.
- **Notifications** (with roadmap A5):
  - "You made the Champions' Cup — confirm by tomorrow"
  - "Your match is ready"
  - "6 hours left to play your match"
  - "You won! Semi-final next"
  - "The Final is today"

---

## 8. Fairness and anti-cheat

- The **server** makes the boards one at a time, checks each answer and measures the time (as for League Runs and the Daily puzzle). Each run is played once; opening it starts the clock.
- **The same boards for both players** could tempt the second player to get the boards from the first. Defenses:
  - the opponent's result stays hidden until you've finished your own run
  - board *n* is only made when a player reaches it, from a seed that stays secret
  - a run far better than the player's normal League runs is flagged for review
- **Two accounts on one phone** can't both qualify (the League's device check).
- **Admin tools** (roadmap A7): replace a qualifier, give a match to one player, extend a deadline, re-run a round.

---

## 9. Building it (server)

| Table | Holds |
|---|---|
| `cups` | id, number, the two League weeks it's based on, status (qualifying / running / done), starts_at |
| `cup_players` | cup_id, user_id, seed, best_rounds, best_ms, confirmed_at, out_in_round |
| `cup_matches` | cup_id, round (1 = Round 1 … 4 = Final, 5 = 3rd place), slot, player_a, player_b, deadline, winner, status |
| `cup_matches` (continued) | also the match's secret seed; board *n* = `createRound(def, seed + n)`, with a different color set each board (growing, `cupBoardDef(n)`) or the 16-hexagon Honeycomb (Final) |
| `cup_runs` | match_id, user_id, started_at, boards_cleared, total_ms, finished_at, ended_by (mistake / left the app / deadline) |
| `cup_run_boards` | match_id, user_id, board number, shown_at, submitted_at, correct, rebuild_ms (the evidence for each board) |

- **Server functions:**
  - `cup-open` (scheduled every second Sunday after the League close): picks and seeds the 12, creates Round 1, sends invitations
  - `cup-confirm`: a qualifier confirms, or the next player is invited at the 24-hour deadline
  - `cup-run-start` / `cup-next-board` / `cup-submit-board`: the League Run pattern (league-system.md section 6). The server hands out one board at a time, checks it, and keeps the clock; one wrong tile ends the run
  - `cup-round-close` (scheduled at each deadline): forfeits, fills in the next round, starts the 3rd-place match after the semi-finals
  - `cup-close`: gives the champion's rewards once
- **Reuses** what's built:
  - seeded boards (`createRound(def, seed)`, with Honeycomb matching edges)
  - the color schemes (`palettes.ts`)
  - the Endless run screens with their running timer
  - the Daily puzzle's server pattern
  - grants, the weekly ceremony, and realtime for the live bracket
- **New level shape:** a 16-hexagon Honeycomb (rows 5, 6, 5) for the Final, next to the 13-hexagon one in Shapes.
- **Needs first:** roadmap A3 (the real League backend, with real Gold Leaf players and scores). Until then the Cup can be shown with **sample players**, like the League today.
- **Tests:**
  - seeding and byes, every bracket path, fewer than 12 players
  - forfeits, ties (most boards, then total time, then who played first)
  - both players get the same boards in the same order
  - the 3rd-place match, rewards given once

---

## 10. Still open

Nothing blocks building. One thing to watch after the first Cups:
- **What happens after 5×5:** the request was cut off at "and in the 5x5"; for now it stays 5×5 at 20 s.
- **Very long runs:** with no end, a strong player could go on for a long time at 5×5. If runs get too long for the 48-hour window, options are a gentle squeeze (e.g. the look time drops by a second every 10 boards) or a cap with time as the tiebreak.
