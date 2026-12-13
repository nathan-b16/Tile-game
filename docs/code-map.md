# Code map

A guide to every part of Twirly Tiles: what each file does, how the pieces talk to each other, and
where to look when you want to change something. You don't need to read code from top to bottom.
Find the feature in **"Where do I find…?"**, open that one file, and read its first comment.

*Written 2026-12-13. When files are added or renamed, update this page.*

---

## 1. The big picture

```
 ┌──────────────────────── The phone (the app) ────────────────────────┐
 │  index.ts → App.tsx  (the brain: what's on screen, the game flow)    │
 │      │                                                               │
 │      ├── Screens:  Home · League · Workshop · Profile (Me) · Settings│
 │      │             SignIn · Paywall · Tutorial · WhatsNew · …        │
 │      ├── The board: Board.tsx → Tile.tsx (one tile)                  │
 │      ├── Rules (no screens): game.ts · levels.ts · daily.ts ·        │
 │      │                       leagueRules.ts · palettes.ts            │
 │      ├── Sound: sound.ts · music.ts · feedback.ts · reveal.ts        │
 │      ├── Saving: storage.ts (on the phone) · sync.ts (merge w/ cloud)│
 │      └── Server link: backend.ts · account.ts · leagueClient.ts      │
 └───────────────────────────────┬──────────────────────────────────────┘
                                 │ internet
 ┌───────────────────────────────▼──────── Supabase (the server) ───────┐
 │  Database (PostgreSQL): accounts, saves, League, Daily, check-ins    │
 │     → built by supabase/migrations/*.sql                             │
 │  Edge Functions (small server programs): league · daily ·            │
 │     test-purchase · revenuecat-webhook   → supabase/functions/       │
 │  They use the SAME rules files as the app (supabase/functions/_shared│
 │     is a copy of src/game.ts, daily.ts, leagueRules.ts, palettes.ts) │
 └──────────────────────────────────────────────────────────────────────┘

 Website (Cloudflare Pages): web/     ·  Releases: .github/workflows/ + EAS
```

**Three ideas to keep in mind**

1. **`App.tsx` holds the state; screens just show it.** The screens (Home, League, Settings…) get
   their data and their buttons' actions from `App.tsx` as *props* (inputs). To change what a
   button *does*, look in `App.tsx`; to change how something *looks*, look in the screen's file.
2. **Rules files have no screens.** `game.ts`, `levels.ts`, `daily.ts`, `leagueRules.ts` are plain
   logic. They're the easiest files to read, and the tests check them.
3. **The server never trusts the app** for anything that matters (League scores, Daily results,
   purchases, rewards). It rebuilds the board itself and checks the answer.

---

## 2. Where do I find…?

| I want to change… | Look in |
|---|---|
| The open/closed switches (Coming soon games, Premium, League for Premium…) | `src/levels.ts`, `src/Paywall.tsx`, `src/testing.ts`, `src/SignIn.tsx`, `src/updateGate.ts`, all listed in [launch-day-preparation.md](launch-day-preparation.md) |
| The list of games, their timers, hints, stars | `src/levels.ts` (`LEVELS`, `TIERS`) |
| Which games are Coming soon | `src/levels.ts` → `COMING_SOON`, `CLASSIC_HIDDEN`, `ENDLESS_LOCKED` |
| How a board is made, how tiles are checked, how stars are given | `src/game.ts` (`createRound`, `checkBoard`, `scoreStars`) |
| The Daily puzzle (which board, which day) | `src/daily.ts`, then `npm run sync-shared` |
| League rules (weeks, runs per day, crowns) | `src/leagueRules.ts`, then `npm run sync-shared`; the database part is in `supabase/migrations/…_league.sql` |
| Color sets | `src/palettes.ts` (add new ones at the **end** only) |
| The home screen | `src/Home.tsx` (+ `DailyCard.tsx`) |
| The League tab | `src/League.tsx` (+ `WeeklyResults.tsx`, `ChampionsCup.tsx`) |
| The Workshop (shop) and its prices | `src/Workshop.tsx` (screen), `src/skins.ts` (items and prices) |
| The Me tab | `src/Profile.tsx`, `src/banners.tsx` |
| Settings rows, links, support email | `src/Settings.tsx` |
| Sign-in screens and name rules | `src/SignIn.tsx` |
| The Premium page | `src/Paywall.tsx` |
| The "What's new" window text | `src/WhatsNew.tsx` (+ `CURRENT_NEWS` in `src/meta.ts` to show it again) |
| The tutorial | `src/Tutorial.tsx` |
| Colors, fonts, the wood look | `src/theme.ts`; buttons and icons in `src/ui.tsx` |
| How a tile looks or animates | `src/Tile.tsx` |
| Board size and placement on screen | `src/layout.ts`, `src/Board.tsx` |
| Sound effects | `src/sound.ts` (playing), `src/soundNames.ts` (the list), `tools/make-sounds.cjs` (making the files) |
| Music | `src/music.ts` (playing), `tools/make-music.cjs` (making the loops) |
| When sounds play during the Check wave | `src/reveal.ts` |
| Vibration | `src/feedback.ts` |
| What's saved on the phone | `src/storage.ts` |
| Merging the phone's save with the cloud | `src/sync.ts` |
| Server address, calling server functions, error messages | `src/backend.ts` |
| Guest / email sign-in, Premium status, Daily streak | `src/account.ts` |
| Talking to the League server | `src/leagueClient.ts` |
| The "Time to update" screen and minimum build | `src/updateGate.ts`, `src/UpdateRequired.tsx` |
| What happens when a game starts, ends, or Check is tapped | `App.tsx` → the `// ---- Actions ----` section |
| The Android back button | `App.tsx` (search for `BackHandler`) |
| Database tables and server rules | `supabase/migrations/` (one file per change, in date order) |
| The League / Daily server code | `supabase/functions/league/`, `supabase/functions/daily/` |
| The website, privacy policy, terms | `web/` |
| Releasing (test app → players, builds) | [releasing.md](releasing.md), `.github/workflows/` |
| Tester activity report | `scripts/tester-grid.sql` |

---

## 3. How a game flows (the "phase")

`App.tsx` keeps one value called `phase` that says which part of a game is on screen:

```
 home ──tap a game──▶ memorize ──time's up──▶ play ──tap Check──▶ result
   ▲                  (pattern shown,         (pattern hidden,     (stars, Next /
   │                   countdown, heartbeat    you turn tiles;     Home buttons)
   │                   in the last 3 s)        whoosh sound)            │
   └──────────────────────────── Home ◀─────────────────────────────────┘
                                  Next ──▶ memorize (next round)
 settings: the Settings screen (a phase of its own, so the game is paused behind it)
```

The functions behind each arrow, all in `App.tsx`:

| Arrow | Function |
|---|---|
| tap a game | `startTier` (Classic boards), `startLevel` (Shapes/Twists), `startEcho`, `startSurvival` (Endless and League Runs) → all call `startRound` |
| time's up | an effect watches the clock and calls `startPlay` |
| tap a tile | `rotate` (turns it a quarter) |
| hint | `giveHint` (solves one tile and locks it) |
| tap Check | `check` → the reveal wave → `playAfterWave` |
| leave the result | `closeResult`, `goHome` |

**A *run*** (`run` in `App.tsx`) says *what* is being played: a Classic board (`tier`), a Shape
or Twist (`level`), the Daily (`daily`), or an Endless/League run (`survival`).

**Endless is closed-book:** leaving the app during an Endless or League run (for example, to look
at a screenshot) ends the run. Look for the comment that starts with "Endless is closed-book".

---

## 4. `App.tsx`, section by section

`App.tsx` is the biggest file (about 1,700 lines) because it holds all the state the screens share.
It's split into sections with comment headings that start with `// ----`. Use your editor's search
(Ctrl+F) for `// ----` to jump between them:

| Section heading | What's in it |
|---|---|
| (top) | Imports; the `Phase` and `Run` types; `MUST_UPDATE` (the update gate) |
| `function Game()` start | All the `useState` lines: every value that can change (phase, board, stars, wallet, settings…) |
| `// ---- Account (backend)` | Connects to the server (`useAccount`), works out Premium |
| `// ---- Saved progress` | Loads the save once, writes it whenever it changes |
| `// ---- Cloud save` | Merges the phone's save with the account's, then uploads changes |
| `// ---- Daily allowances` | Clues per day, free Endless runs per day |
| `// ---- League` | The week's board, the 3 runs a day, weekly results |
| `// ---- Clock` | The 10-times-a-second tick while memorizing |
| `// ---- Endless is closed-book` | Ends the run if the app is left |
| (just after) | Sounds warm-up, **music** track choice, **back button** |
| `// ---- Actions` | Everything a button does: start games, rotate, hint, check, results, League runs, reset |
| `// ---- Carpentry Workshop` | Buying woods, animations, banners with stars and crowns |
| `// ---- Screens` | What's drawn: the tabs, the game screen, and all the drawers/windows |

---

## 5. Every file in `src/`

### Screens (what you see)

| File | What it is |
|---|---|
| `Home.tsx` | The Play tab: the hero board, Daily card, trophy shelf, "All games" drawer with every game and its lock |
| `DailyCard.tsx` | "Today's puzzle" card with the streak flame and shields |
| `DailyResult.tsx` | The Daily result: stars, your place today, streak, time to the next puzzle |
| `League.tsx` | The League tab: this week's board, Cup, Hall of Fame, Rules; also `RankBadge` |
| `WeeklyResults.tsx` | The window that shows last week's League result |
| `ChampionsCup.tsx` | The Champions' Cup trophy, drawn in code |
| `Workshop.tsx` | The Carpentry Workshop shop (woods, tile animations, banners) |
| `Profile.tsx` | The Me tab: name, banner, trophies, titles, history |
| `Settings.tsx` | Settings: sound, music, haptics, accessibility, help, legal, account |
| `SignIn.tsx` | Sign-in steps (email → code → name and birth year); `SOCIAL_SIGN_IN` switch; name rules |
| `Paywall.tsx` | The Premium page; `PREMIUM_SHOWN` and `PURCHASES_OPEN` switches |
| `Tutorial.tsx` | The first-time 2 by 2 tutorial |
| `WhatsNew.tsx` | "What's new" window after an update |
| `UpdateRequired.tsx` | "Time to update" screen for builds that are too old |
| `TabBar.tsx` | The bottom tabs: Play, League, Workshop, Me |

### Building blocks (used by many screens)

| File | What it is |
|---|---|
| `Board.tsx` | Lays out a whole board of tiles and runs the Check wave |
| `Tile.tsx` | One tile: its colors, turning animation, badges, entry animations |
| `Sheet.tsx` | The wooden drawer that slides up from the bottom (with keyboard handling) |
| `ui.tsx` | Shared pieces: `WoodGrain` background, `Block` buttons, `Tray`, `Stars`, and all the small icons; `type` (text styles) |
| `theme.ts` | The colors (`WOOD`, `INK`, `PAINT`) and fonts |
| `layout.ts` | Screen-size maths: how big a board can be, where each tile goes (square, honeycomb, triangles, rings) |
| `Confetti.tsx` | The confetti burst |
| `SymbolMark.tsx` + `symbols.ts` | Shapes on tiles for color-blind players (Settings → Tile symbols) |
| `banners.tsx` | Profile banner pictures |
| `KeepAlive.tsx` | Keeps tabs built after the first visit, so switching is instant |
| `ErrorBoundary.tsx` | Shows a friendly "Try again" screen instead of crashing |

### Game rules (no screens; tested)

| File | What it is |
|---|---|
| `game.ts` | The core: colors, board shapes, making a round (`createRound`), checking (`checkBoard`), stars (`scoreStars`). **Shared with the server.** |
| `levels.ts` | Every game (`LEVELS`), the Classic boards (`TIERS`), the order they unlock, and most **switches** |
| `daily.ts` | Which board is the Daily on which day; the UTC day. **Shared with the server.** |
| `leagueRules.ts` | League weeks, runs per day, crowns, how League rounds get harder. **Shared with the server.** |
| `palettes.ts` | The four-color sets. **Shared with the server.** |
| `reveal.ts` | Timing of the Check wave and which notes play |
| `skins.ts` | Workshop items, prices, daily clue and Endless limits |
| `names.ts` | Suggested player names ("OakFox42") |

### Sound

| File | What it is |
|---|---|
| `sound.ts` | Plays sound effects instantly (pre-loaded players); follows the Sound setting |
| `soundNames.ts` | The list of sound files |
| `music.ts` | Background music: calm at home, focus in puzzles, drums in Endless; fades; dips under important sounds; pauses when the app is closed |
| `feedback.ts` | A tap or result = a vibration and a sound |

### Saving and the server

| File | What it is |
|---|---|
| `storage.ts` | Saves progress on the phone (`loadSave`, `writeSave`) |
| `sync.ts` | Merges the phone's save with the cloud save, never losing progress |
| `meta.ts` | Profile, League rank, trophies, titles, settings and their defaults; `CURRENT_NEWS` |
| `backend.ts` | The Supabase connection; `callFunction` for server functions; friendly error messages |
| `account.ts` | `useAccount`: guest sign-in, email codes, profile, Premium, Daily, gifts, auto-reconnect, daily check-in |
| `leagueClient.ts` | `useLeague` and the League server calls (start a run, send a round, results) |
| `updateGate.ts` | Decides if this copy of the app is too old (`MIN_ANDROID_BUILD`) |
| `testing.ts` | The `TESTING` switch for the developer controls (off) |

### Tests (`src/__tests__/`)

One test file per rules file (`game.test.ts`, `daily.test.ts`, `sounds.test.ts`…). They run with
`npm test` and on GitHub for every push. If you change a rule on purpose and a test fails, the test
tells you which rule changed: update the test to the new rule.

---

## 6. The server (`supabase/`)

### Database changes (`supabase/migrations/`)
Each file is one change to the database, applied in date order. **Never edit an old one**; add a
new file. `scripts/all-migrations.sql` is all of them in one file, for pasting into the SQL Editor.

| File | What it adds |
|---|---|
| `…1126…_accounts.sql` | Profiles, entitlements (Premium), purchases, cloud saves, settings, devices |
| `…1129…_plus_gift_crowns.sql`, `…_plus_yearly.sql` | Premium Plus gifts and the yearly plan |
| `…1129…_daily.sql`, `…_daily_solved_share.sql` | The Daily puzzle, streaks, "% solved today" |
| `…1130…_guest_merge.sql` | Moving a guest's progress into an existing account |
| `…1130…_table_grants.sql` | Which tables players may read or write |
| `…1201…_rank_names.sql` | Bronze / Silver / Gold ranks |
| `…1201…_league.sql` | The whole League: weeks, divisions, runs, results, Hall of Fame |
| `…1202…_league_open.sql` | The switch that opens the League to free players (`app_settings`) |
| `…1203…_checkins.sql` | Daily check-ins for the tester grid |

### Server programs (`supabase/functions/`)

| Folder | What it does |
|---|---|
| `league/` | League Runs: makes every board, checks every answer, keeps the time |
| `daily/` | The Daily: gives today's board, checks the answer, updates the streak |
| `revenuecat-webhook/` | (For launch) receives real purchases from RevenueCat |
| `test-purchase/` | Test-only fake purchases; refuses to run unless turned on locally |
| `_shared/` | **Generated copies** of the app's rules files. Don't edit; edit `src/` and run `npm run sync-shared` |

---

## 7. Everything else

| Folder / file | What it is |
|---|---|
| `assets/` | Icons, fonts, sounds (`sounds/`), music (`music/`), banner pictures, trophy drawing |
| `web/` | The website at twirlytiles.nsg-labs.app: home, privacy, terms; purchase pages kept for launch (redirected away in `web/_redirects`) |
| `web/tools/` | Local helpers: `serve.cjs` (preview the site), `shoot.cjs` / `shoot-store.cjs` (take screenshots) |
| `tools/make-sounds.cjs`, `tools/make-music.cjs` | Make every sound and music file from code (original, copyright-free) |
| `scripts/make-icons.cjs`, `scripts/make-store-art.cjs` | Draw the app icons and the Play Store feature graphic |
| `scripts/sync-shared.cjs` | Copies the rules files to the server (`npm run sync-shared`) |
| `scripts/supabase.ps1`, `supabase-cli.Dockerfile` | Run the database on your own PC for testing |
| `scripts/tester-grid.sql` | The 14-day tester activity report |
| `.github/workflows/` | `check` (every push), `release-preview` (to the test app), `publish-to-players`, `build-app` |
| `app.json` | App name, icon, package name, permissions, version |
| `eas.json` | Build profiles (test app = `preview`, store = `production`) |
| `package.json` | Libraries and the `npm run …` commands |
| `store/` | Play Store icon, feature graphic and screenshots |

### Docs (`docs/`)

**Current, keep up to date:**
- [code-map.md](code-map.md): this page
- [launch-day-preparation.md](launch-day-preparation.md): every switch and what to set at launch
- [releasing.md](releasing.md): how to send changes to the test app, players and Google Play

**Plans written before building:** useful background, but the code may differ:
`accounts-and-payments-plan.md`, `app-screens.md`, `aws-launch-plan.md`, `league-backend-plan.md`,
`league-plan.md`, `league-system.md`, `pricing-plan.md`, `roadmap-features-and-engineering.md`,
`sign-in-flow.md`, `sound-sync-plan.md`, `sounds-and-goals-plan.md`, `tournament-plan.md`.

---

## 8. Commands you'll use

```powershell
npm run check          # everything: server copies, typecheck, lint, tests (run before pushing)
npm test               # only the tests
npx expo start --web   # run the app in the browser on your PC
npm run sync-shared    # after changing game.ts, daily.ts, leagueRules.ts or palettes.ts
```

---

## 9. Reading TypeScript: the few things you need

| You see | It means |
|---|---|
| `const x = 5` | A value that doesn't change |
| `const [stars, setStars] = useState(0)` | A value that **can** change; `setStars(3)` changes it and redraws the screen |
| `function Home(p: Props) { return (<View>…</View>) }` | A **component**: a piece of screen. `p` (props) is what it's given |
| `<Block label="Play" onPress={startTier} />` | Draws a `Block` button, with the text "Play", that calls `startTier` when tapped |
| `useEffect(() => { … }, [phase])` | "Run this whenever `phase` changes" |
| `a ? b : c` | "If `a` then `b`, otherwise `c`" |
| `x ?? 0` | "`x`, or 0 if `x` is missing" |
| `type Run = { kind: 'level'; idx: number } \| …` | Describes the shape of a value; no code runs |
| `export` | Other files may use this |
| `// …` and `/** … */` | Comments, for people only. Most files start with one that explains the file |

Tip: in VS Code, **Ctrl+click** a name to jump to where it's defined, and **Shift+F12** to see
everywhere it's used.
