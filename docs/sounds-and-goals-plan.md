# Twirly Tiles: sounds, game feel, goals and achievements

> **Sounds changed on 2026-12-23: see [sound-rework.md](sound-rework.md).** Check now plays one simple note,
> by stars. The parts below about notes per tile, stars and near misses are history.

Plan from 2026-11-29. Two ideas from "how can the game be more fun":

- **Part 1: Sounds and game feel.** Sounds, a celebration on perfect boards, a kinder "so close!" message, and a snappier tile turn.
- **Part 2: Goals, plaques and mastery.** Daily goals, wooden achievement plaques, and a collection page.
- **Part 3: Copyright-safe audio.** Every sound in the app is either made by us or has a recorded free license. This applies to Part 1 and to any music added later.

Related: [roadmap-features-and-engineering.md](roadmap-features-and-engineering.md) (Daily puzzle, tests, error screen), [app-screens.md](app-screens.md) (section 6 asks for sounds and haptics), [pricing-plan.md](pricing-plan.md).

Sizes are rough: **S** = a day or two, **M** = about a week, **L** = two weeks or more (one developer).

---

## Already done: 12 four-color schemes (2026-11-29)

You asked for 10 new four-color schemes wherever there are four colors, except Endless. They are in `src/palettes.ts`: **Classic, Sunset** (as before), then **Ocean, Candy, Autumn, Berry, Forest, Neon, Pastel, Fire, Winter, Jewel**.

- **Classic boards (3×3, 4×4, 5×5):** the colors move to the next scheme each time you pass a game. Saved games keep working: Classic and Sunset stay first in the list, and new schemes are only ever added at the end.
- **Every Shape and Twist** gets a different color set every round, never the same twice in a row: the four-color ones from the 12 schemes, Cubes and Triangles from 8 three-color sets, Flower and Honeycomb from 6 six-color sets (`SCHEMES3`, `SCHEMES6` in src/palettes.ts, added 2026-12-01). Classic boards move to the next scheme every round. The Heart shape was removed (2026-12-01).
- **Daily puzzle:** a different scheme every day, the same for everyone (the server uses the same list). The size and time still follow the weekday.
- **Endless and the League:** unchanged, always Classic.
- **Checked by tests:** every scheme has four different colors that are easy to tell apart (CIE Lab distance of at least 30), and stays readable for red-green color blindness (at least 9 after a simulation). A few schemes' colors were changed because they failed that test.
- **Still hard for some color-blind players:** Ocean, Pastel and Forest are the weakest. The **tile symbols** setting (Settings → Accessibility) is the real fix, and it is now built (see "Tile symbols" below).

---

## Status: sounds built (2026-11-29)

**Built and checked:**
- **27 original sounds** in `assets/sounds/`, made by `tools/make-sounds.cjs` (run `node tools/make-sounds.cjs` to rebuild them exactly). About 1.4 MB in total. `assets/sounds/LICENSES.md` records every one as original; a test fails if a file has no row there.
- **The player** is `src/sound.ts` (uses `expo-audio`): players are made once and reused, the busy sounds are made ready at startup, tile turns have two players taking turns, and an audio error can never crash the game.
- **Settings:** the Sounds switch works, there is a **"Play a test sound"** row, and **"Sounds when phone is on silent"** now controls `playsInSilentMode` (off by default). Sounds mix with the player's own music, so a podcast keeps playing.
- **Where each sound plays:**

| Sound | When |
|---|---|
| `turn1` to `turn3` | A tile turns (a different click each time, never the same twice in a row) |
| `check` | You tap Check |
| `right0` to `right9` | The check wave: each right tile plays the next note up the scale, in time with its hop (not in Endless). Wrong tiles only shake: the `wrong` knock played over the notes, so it's not used any more |
| `perfect` | After the wave, when every tile is right |
| `nearMiss` | After the wave, when exactly one tile is wrong |
| `star1` to `star3` | After the wave, one rising note per star when neither of the above applies |
| `tap` | Buttons and tab changes (Check has its own sound) |
| `tick` | Each of the last 5 seconds of looking |
| `gift` | A monthly Premium Plus gift arrives |
| `streak` | The 7-day streak reward arrives |
| `shield` | A shield saves your Daily streak |
| `trophy`, `promote` | The weekly League results (trophy first, then promotion) |

- **Tests (171 in all):** every file is a valid, quiet-enough, non-silent WAV with a license row; the wave timing and note climbing; the result sounds; the player (rewinds then plays, reuses players, respects the switch, never throws, sets the silent-mode option); and tile-turn variety.
- **Checked in the running app** by recording what plays: a 4×4 board played 5 ticks, a different click per turn, `check` at once, then one sound per tile about 60 ms apart; a solved board played a clean run `right0` to `right9` and then `perfect`. All 27 files also decode as real audio in a browser.
- **Plugin settings:** `expo-audio`'s default settings would have added microphone permission, background audio and a foreground service. `app.json` turns all of those off, since the game only plays short effects.

**Not tested yet: how the sounds sound and how fast they start on a real phone.** I can't hear them from here. Step 1.2.4 below (the latency test) is still to do on your iPhone and Android phone.

**Not built yet from Part 1:** the confetti and star-fill animation (1.3), the "One tile away!" wording and the pulse on the last wrong tile (1.4, the `nearMiss` sound already plays), and the snappier tile turn animation (1.5).

---

# Part 1: Sounds and game feel

## 1.1 Goal
Every tap should feel good, every win should feel like a win, and a near miss should feel like "one more try". Nothing here changes the rules or the scores.

## 1.2 Sounds

### The tool
**`expo-audio`** is Expo's audio library for SDK 58. From its documentation (read 2026-11-29):
- It works in **Expo Go**, so no new development build is needed to try sounds.
- **Preload** each sound once when the app starts (the docs say to do it before any screen renders). A preloaded sound then starts with very little delay.
- **Replay** a sound from the start with `seekTo(0)` then `play()`. Volume is 0 to 1.
- **Audio mode:** `interruptionMode: 'mixWithOthers'` is the recommended setting for sound effects, so a player's own music or podcast keeps playing. `playsInSilentMode` controls whether the iPhone silent switch is respected.
- The documentation has no special pool for many short effects and recommends another library (React Native Audio API) when you need exact low-latency control. So the first job is a **latency test on a real phone**; see 1.2.4.
- I couldn't confirm from that page whether the older `expo-av` audio is still supported in SDK 58, so the plan uses only `expo-audio`.

### 1.2.1 The sound list
Each sound is short (mostly under half a second), mono, and made by us (Part 3).

| Sound | When | What it is like |
|---|---|---|
| `turn1`, `turn2`, `turn3` | A tile turns | A soft wooden click, three slightly different pitches picked at random so it never sounds like a machine |
| `check` | You tap Check | A light wooden "tok" |
| `right(n)` | During the check reveal, a right tile | A marimba note that **climbs a scale** with each right tile, so a perfect 3×3 board plays a rising run of 9 notes |
| `wrong` | During the check reveal, a wrong tile | A low, dull wooden knock |
| `perfect` | A perfect board | A quick marimba arpeggio with a soft sparkle on top |
| `star1`, `star2`, `star3` | Each star fills in on the result | Three notes, each higher than the last |
| `nearMiss` | One tile wrong | A gentle two-note "almost" |
| `tap` | Buttons | A very quiet click |
| `tick` | Last 5 seconds of the look time | A soft tick; it speeds up |
| `shield`, `streak` | A shield saves your streak, a 7-day reward | A warm three-note arpeggio |
| `promote`, `trophy` | League results | A longer marimba flourish (about 2 seconds) |
| `gift` | The monthly gift or a goal reward | A light bell-like chime |

About 20 sounds, around 1 MB in total as WAV.

### 1.2.2 How the app plays them
- **One place:** `src/sound.ts` with `playSound(name)`. It preloads everything at startup, rotates 2 to 3 players per busy sound so fast taps can overlap, and does nothing when sounds are off.
- **Hooked into what exists:** `src/feedback.ts` already calls `tapFeedback()` when a tile turns and `resultFeedback()` on Check for the vibration. The sound is added in the same functions, so the sound and the vibration always happen together. The check-reveal wave (the per-tile hop or shake) plays `right(n)` or `wrong` on each tile's own start time.
- **Settings:** the "Sounds" switch already exists in Settings (it says "coming soon"); it gets turned on. Add a volume slider only if players ask.
- **Silent switch:** respect it by default (`playsInSilentMode: false`) so a muted phone stays silent in meetings. A Settings switch, "Sounds when phone is on silent" (already built, off by default), sets `playsInSilentMode: true` for players who want sound anyway.
- **Never the only signal:** every sound has a visual twin, so nothing is lost with sound off or for deaf players.

### 1.2.3 Done when (sounds)
- [ ] Every sound in the table plays at the right moment, and none plays twice by accident.
- [ ] Sounds off in Settings means total silence; haptics still follow their own switch.
- [ ] Silent switch on means silence; a podcast keeps playing underneath when sounds are on.
- [ ] A perfect 3×3 board plays an unbroken rising run in time with the check wave.

### 1.2.4 Latency test (do this first, size S)
Build the 3 busiest sounds (`turn1`, `right`, `wrong`) and test on one iPhone and one Android phone, in Expo Go and then in a development build:
- **Target:** under 80 ms from tap to sound.
- **If it's slower:** use WAV (no decoding), keep more players in each pool, and as a last resort switch to React Native Audio API (needs a development build).
- Record the result in this document before building the rest.

---

## 1.3 Perfect-board celebration

- **When:** all tiles right, in Classic, Shapes, Twists and the Daily. Not in Endless (rounds are fast and the run ends on a miss).
- **What happens (about 1.5 seconds):**
  1. The check wave runs (already built), each right tile with its rising note.
  2. A burst of confetti from the board: about 40 small squares and triangles in the colors of the board's own scheme (so Ocean boards burst in Ocean colors).
  3. The three stars fill in one at a time with a small pop and `star1`/`star2`/`star3`.
  4. A gold "Perfect!" stamp on the board that settles with a small bounce.
- **Tapping anywhere skips it.**
- **How:** `react-native-svg` shapes moved with `Animated` on the native driver (no new library), a `Confetti` component in `src/Confetti.tsx`, shown above the result board.
- **Calm option:** when the phone's "reduce motion" setting is on, skip the confetti and the stamp bounce and just fade the "Perfect!" in. Check it with `AccessibilityInfo.isReduceMotionEnabled()`.
- **Done when:** it runs smoothly on a mid-range Android phone (no dropped frames you can see), skips on tap, and respects reduce motion.

## 1.4 "So close!" feedback

- **What:** when exactly one tile is wrong, the result says **"One tile away!"** instead of "8 of 9 right". With two wrong: "Two tiles away". The wrong tile pulses gently for a second so the eye goes straight to it.
- **Tone:** never negative. A miss says what you almost did, not what you failed.
- **Under 75%:** the usual text, plus "Look at the answer below, then try again" so the answer board becomes part of learning.
- **Done when:** the wording matches the number of wrong tiles in every game type (including Spot the Change, where it counts missed and wrong marks).

## 1.5 A snappier tile turn

- **Today:** a 220 ms turn with a back-ease.
- **Change:**
  - the turn takes about 150 ms
  - the tile squashes slightly on press (scale 0.94) and springs back as it turns
  - the sound and vibration happen on the press, not at the end
- **Rules:** only the native-driver properties `transform` and `opacity`, no layout changes while a tile turns, and the Triangles board (which hit-tests the whole board) must still pick the right tile.
- **Done when:** a fast player can turn tiles at least 6 times a second without the turn animation falling behind.

## 1.6 Part 1: build order

| Step | Work | Size |
|---|---|---|
| 1 | Latency test with 3 sounds (1.2.4): **to do on a real phone** | S |
| 2 | ~~The sound-making script and the full sound set (Part 3)~~ done | M |
| 3 | ~~`sound.ts`, hooked into feedback and the check wave~~ done | S |
| 4 | Snappier tile turn (1.5) | S |
| 5 | "So close!" text and pulse (1.4) | S |
| 6 | Confetti and star fill (1.3) | M |

Total: about 2 weeks.

---

# Part 2: Goals, plaques and mastery

## 2.1 Goal
Give a session a purpose and give long-term players something to collect, without pressure. The audience includes players under 13, so there is **no penalty for missing a day, no countdown panic, no random rewards** (the Workshop is direct-purchase only), and no goal notifications.

## 2.2 Daily goals

### The rules
- **3 goals a day,** one easy, one medium, one hard, shown as three wooden pegs that fill in.
- **The same for everyone** each UTC day (the day changes at 00:00 UTC, like the Daily puzzle), chosen from a pool by the date. Players can talk about them ("I got the 4×4 one").
- **One free swap per day:** a player can replace one goal they don't like.
- **Free players** get goals from Classic boards, Endless (up to its free limit) and the Daily. **Premium players** also get goals about Shapes and Twists. A free player never gets a goal they can't do.
- **Rewards (stars, no random boxes):** easy 2, medium 4, hard 6, and 3 extra for finishing all three, so at most **15 stars a day**. Amounts are in a table in code and can be tuned.
  - Check against the economy: a banner costs 100 stars and a shield 10, so goals alone buy a banner in about a week. That's meant to feel like a pleasant extra, not the main way to earn.
- **No streak for goals.** Missing a day costs nothing.

### The goal pool
| Easy | Medium | Hard |
|---|---|---|
| Play 3 games | Get 2 perfect boards | Get a perfect board under the par time |
| Earn 5 stars | Finish a 4×4 board | Get 3 stars on a 5×5 board |
| Finish today's Daily puzzle | Play a board in a color scheme you haven't played yet | Get 3 perfect boards in a row |
| Play any game with no clues | Play 3 Classic boards without a single clue | Clear 5 rounds in Classic Survival |
| (Premium) Play a Shape | (Premium) Pass a Twist | (Premium) Get 3 stars on a Shape or Twist |

Goal text is written once in a table: `{ id, tier, text, event, target, premiumOnly }`.

### How progress is counted
- The game emits **events** at the moments that already exist in `App.tsx`: `gameFinished { kind, size, scheme, stars, perfect, seconds, cluesUsed }`, `dailyDone`, `endlessEnded { mode, rounds }`.
- A pure module `src/goals.ts` has `pickGoals(day, premium)` and `applyEvent(progress, event)`. No React in it, so it's easy to test (Part B3 style).
- Progress is stored in the save, in `meta.goals = { day, picked: [...], progress: [...], swapped: bool, claimed: [...] }`, and syncs like the clue counters: later day wins, higher progress wins.

### Where players see it
- The Home "Today's puzzle" card grows a second line, **"Goals 1 of 3"** with three small wooden pegs. Tapping opens a **Goals** sheet with the three goals, progress bars, the swap button and the rewards.
- A small wooden sign slides in from the top when a goal is done ("Goal done: +4 stars"), with the `gift` chime.

### Cheating
Goal progress is counted on the phone, so a modified app could claim it. That's acceptable at 15 stars a day (stars have no cash value), until the wallet moves to the server (roadmap A2). Then:
- The phone claims a goal with a server function, which also checks the day, the daily cap of 15 stars, and one claim per goal.
- Goals about the Daily puzzle and the League are checked by the server, because it already checks those games.

## 2.3 Achievement plaques

### What they are
Wooden plaques on a shelf in **Me → Plaques**. Locked ones are dark outlines with a progress bar ("12 of 50 perfect boards"). Each series has up to three tiers, shown as bronze, silver and gold wood.

### The list (about 40 plaques)
| Series | Tiers or examples |
|---|---|
| **Perfectionist** | 10, 50, 250 perfect boards |
| **Speedy** | A perfect 3×3 under 12 s, a perfect 4×4 under 30 s, a perfect 5×5 under 60 s |
| **No clues** | 10, 50, 200 games finished without a clue |
| **Painter** | A 3-star board in 3, 6 and all 12 color schemes |
| **Survivor** | Survival round 10, 20, 30; Classic Survival round 15, 25, 40 |
| **Shape master** | 3 stars on each Shape (one plaque per shape, 5 in all) |
| **Twist master** | 3 stars on each Twist (5 in all) |
| **Daily player** | 7, 30, 100 Daily puzzles finished |
| **Streak** | 7, 30, 100, 365 days (the profile badges planned in the roadmap are these plaques) |
| **Sharp eyes** | Solve a Daily that fewer than 25% of players solved |
| **League** | First League Run, reach Silver and Gold; finish in the top 3 |
| **Collector** | Own 5 woods, 3 banners, every tile animation |
| **Goal getter** | Finish all 3 goals on 7 different days |

### Rewards
- A small one-time star reward per tier (2, 5, 10), shown on the plaque.
- A few top tiers also give a **title** for the profile (e.g. "Painter"), using the titles system that already exists.
- No plaque gives anything that changes a score or a League result.

### How progress is counted
- The same events as the goals, feeding **counters** stored in `meta.stats` (perfect boards, games without clues, best times per size, schemes with a 3-star, Dailies finished, and so on).
- Plaques are **derived**: `earned = counter >= threshold`. Only the counters are saved, so a mistake in the plaque list can be fixed later and plaques re-evaluate on their own.
- The save merge uses "keep the higher counter" and "keep the earlier earned date".
- When a plaque is earned: the wooden sign slides in, `trophy`-style chime, and the plaque glows on the shelf the next time it's opened.

### Profile
The profile shows the **count** ("14 of 41 plaques"). Choosing 3 favorite plaques to show on your League player card is a later extra.

## 2.4 Mastery: the collection page

- **Me → Collection** shows every game and what the player has achieved in it:
  - Classic 3×3, 4×4, 5×5: best stars, best time
  - each Shape and Twist
  - Survival and Classic Survival: best round and time
- **The Color Book:** the 12 color schemes as swatches. A swatch gets a gold stamp once the player has a 3-star board in that scheme. Filling the book gives the **Painter** plaques.
- **Completion bar:** "Collection: 31 of 60" so there's always a next step.

## 2.5 Part 2: build order

| Step | Work | Size |
|---|---|---|
| 1 | `src/stats.ts` (counters) and the event calls in `App.tsx`, with unit tests | S |
| 2 | `src/goals.ts` (pool, daily pick, progress) with unit tests | M |
| 3 | Goals sheet, the pegs on Home, the "goal done" sign | M |
| 4 | Plaque list and earned rules with unit tests | S |
| 5 | Plaque shelf in Me, the "plaque earned" sign | M |
| 6 | Collection page and Color Book | M |
| 7 | Move claiming to the server with the wallet (roadmap A2) | S, after A2 |

Total: about 3 weeks.

## 2.6 Done when
- [ ] Two phones get the same goals on the same UTC day, and a free player never gets a Premium goal.
- [ ] Doing the same thing twice never counts a goal twice; reopening the app mid-goal keeps progress.
- [ ] Missing a day removes nothing from the player.
- [ ] Merging two saves never loses a counter or an earned plaque.
- [ ] Every plaque can actually be earned (a test walks through the list).

---

# Part 3: Copyright-safe audio

## 3.1 The rule
Every sound and every piece of music in the app must be **one of these**, and nothing else:

1. **Made by us:** created for this project (see 3.2). This is the recommended and main way.
2. **CC0 or public domain,** with the source recorded (see 3.3).

Never: recordings or "sound-alikes" copied from other games or films, ringtones, songs, anything "free for personal use", anything under a license that needs attribution or forbids commercial use, or anything of unclear origin.

## 3.2 Make our own sounds with code (recommended)
Sounds are simple enough to be built from math, and then we own them completely.

- **A script in the repository:** `tools/make-sounds.cjs` (run with `node tools/make-sounds.cjs`) writes every sound as a WAV file into `assets/sounds/`. The script is committed; anyone can rebuild the exact files, and there's a record of how each sound is made.
- **Recipes:**
  - **Wood click** (`turn*`, `tap`, `check`): a very short burst of noise passed through a band filter around 1.5 to 2 kHz, plus a short decaying tone near 500 Hz. Three pitch variants.
  - **Marimba note** (`right`, `star*`, `perfect`): a tone plus a bright overtone at 4 times the pitch, each decaying quickly, with a 2 ms soft attack.
  - **Knock** (`wrong`): a low decaying tone near 180 Hz with a short click on top.
  - **Chime** (`gift`): two or three bell-like partials with a longer decay.
  - **Stingers** (`perfect`, `promote`, `streak`, `trophy`): 3 to 8 marimba notes from a plain **major-pentatonic scale** (C, D, E, G, A), each in a rhythm we invent.
- **Format:** mono, 44.1 kHz, 16-bit **WAV**. A 100 ms sound is about 9 KB, so the whole set stays near 1 MB. WAV needs no decoding, which also helps latency. (The audio documentation doesn't list supported formats, so we test WAV on both platforms in step 1.2.4.)
- **Avoiding accidental copies:** notes, scales and simple chords are not protected. A *melody* can be. So the stingers use rhythms and note orders we invented, and **none may resemble a known tune or a well-known game or system sound** (coin and level-up sounds, Windows and Apple start-up chimes, the Duolingo and Candy Crush jingles, and so on). Review rule: if a stinger reminds anyone of something, change it.
- **Result:** the sounds are original, owned by the project, and free of any license obligations. No attribution is needed in the app.

## 3.3 If we ever use other people's sounds
Only **CC0** (public-domain dedication) or true public domain. Good sources: Kenney's audio packs (CC0), OpenGameArt and Freesound filtered to **CC0 only**.

For every file, add a line to `assets/sounds/LICENSES.md`:
- file name in the app, original title, author, source address, license, date downloaded
- a saved copy of the license page (as a PDF or screenshot) in `docs/licenses/`

**Not allowed:** CC-BY (needs attribution), CC-BY-NC or "non-commercial", CC-BY-SA (spreads to our work), "royalty-free" libraries whose terms don't clearly allow redistribution inside an app, and anything without a visible license.

## 3.4 Music
- **Recommendation: no background music at launch.** Many players listen to their own music or podcasts, music adds attention and battery cost, and sound effects carry the "wooden toy" feel. Add music later if players ask for it.
- **If we add it:**
  - **Option A (best): our own,** made with the same synthesis script, a calm 60 to 90 second marimba loop on the pentatonic scale, faded in and out. Same ownership as the sounds.
  - **Option B: hire a composer** with a written agreement that assigns the copyright to us ("work for hire" or an assignment). Keep the signed paper.
  - **Option C: CC0 music** from a source in 3.3, recorded in `LICENSES.md`. The choice is small.
- A music setting is separate from the sounds setting, off by default for new players.

## 3.5 Audio made by AI tools
- **Not for the shipped app,** unless the tool's written terms clearly give us commercial rights and we can keep records. The terms of these services change often, many restrict commercial use, and the copyright status of fully machine-made audio is unclear in many countries.
- Our own synthesis script (3.2) avoids all of that.

## 3.6 Records and checks
- `assets/sounds/LICENSES.md` lists every sound file with its origin: "made by tools/make-sounds.cjs (original)" for ours, or the full record for any exception.
- A **unit test** fails if a file in `assets/sounds/` has no line in `LICENSES.md`, so an unlicensed file can't slip in.
- Before the store release, a lawyer should read this section and the licenses file. **This plan is not legal advice.**
- Apple and Google both ask whether the app uses third-party content; the answer is "no" with only our own sounds.

---

## Decisions (2026-11-29)

1. **Silent switch:** the phone's silent switch mutes the game by default, and Settings has a switch, **"Sounds when phone is on silent"** (off by default), for players who want sound anyway. *(Built: the setting exists and is saved. It takes effect when the sound system is built, by setting `playsInSilentMode` from it.)*
2. **Goal rewards:** 2 / 4 / 6 stars, +3 for all three, so at most 15 a day. **Agreed.**
3. **Goals reset time:** 00:00 UTC, like the Daily puzzle. **Agreed.**
4. **Background music:** not for now. **Agreed.**
5. **Plaque rewards:** *not decided yet.* The plan assumes small one-time stars (2 / 5 / 10 by tier) plus a few titles. The other choice is titles only, with no stars.
6. **Tile symbols:** **built**, and optional in Settings → Accessibility → Tile symbols (off by default).

## Tile symbols (built 2026-11-29)

- **What it does:** a different small shape on every color: circle, triangle, square, plus, star, diamond, handed out in the order of the board's colors. Four-color boards use the first four, Flower and Honeycomb use all six, Cubes and Triangles the first three.
- **Same color, same shape,** on every tile of a board. The shape sits inside its color wedge, points away from the middle, and turns with the tile.
- **Readable on any color:** white or dark brown ink, whichever contrasts better (at least 4 to 1 for all 21 colors), with a thin outline in the other.
- **Where:** everywhere a board is drawn: memorize, play, results, the Home picture, the tutorial. Tiles smaller than about 22 points (the small answer board) skip it, because it would only be a smudge.
- **Files:** `src/symbols.ts` (positions and ink, tested), `src/SymbolMark.tsx` (drawing), `src/Tile.tsx`, `src/Board.tsx`, and the setting in `src/meta.ts` and `src/Settings.tsx`.
- **Checked:** Classic boards, Flower, Cubes, Triangles. The Triangles board is the tightest, because its tiles are small; the symbols there are the smallest.
- **Tests:** 19 tests for positions, six different shapes, a different shape for every color of every scheme, and ink contrast.

## Open decision

**Plaque rewards** (item 5): small stars plus a few titles (recommended), or titles only.

## Suggested order across both parts

1. Latency test with 3 sounds (1.2.4).
2. The sound script and the full set (Part 3.2), then `sound.ts` and the hooks.
3. Snappier turn, "So close!" and the perfect-board celebration.
4. `stats.ts` and `goals.ts` with tests, then the Goals sheet and pegs.
5. Plaques and the Collection page.
6. ~~Tile symbols (accessibility)~~ done.
