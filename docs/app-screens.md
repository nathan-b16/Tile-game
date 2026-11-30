# Twirly Tiles: app screens, navigation and flows

Draft from planning on 2026-11-25. This is the **app side** of the plan: every screen a player sees, how they move between them, and step-by-step flows (creating an account, buying Premium, joining the League…).

The server side is in [league-system.md](league-system.md); tiers and prices in [pricing-plan.md](pricing-plan.md); rewards and the Workshop in [league-plan.md](league-plan.md).

---

## 1. What exists today vs. what's missing

### In the app today
- **Home:** wallet counters, banner, empty trophy shelf, current Classic board, "Play", "All games", "Workshop".
- **All games drawer:** Classic, Shapes, Twists, Endless (+ testing switches).
- **Game screens:** memorize → rebuild → result, for every mode.
- **Carpentry Workshop.**
- Local save on the device only.

### Missing (this document plans all of it)

| Area | Missing |
|---|---|
| Navigation | No tab bar; League, Profile and Settings have no place to live |
| Accounts | No sign-in, no display name, no account at all |
| League | No league board, no standings, no podium, no League Run, no weekly results, no Hall of Fame, no rules page |
| Profile | No profile, no rank badge, no titles, no full trophy cabinet, no stats |
| Purchases | No paywall, no real purchase, no "Restore purchases" |
| Settings | No settings at all: sound, notifications, account, help, legal |
| First launch | No tutorial; a new player is dropped straight on Home |
| Daily puzzle | Not built (free tier feature) |
| Feedback | No sounds, no haptics |
| Accessibility | No colorblind-friendly symbols |
| System states | No offline message, no "update required", no maintenance screen |
| Legal | No privacy policy / terms links (required by both stores) |

---

## 2. Navigation

A **tab bar at the bottom** with four tabs. It's now earned: each tab has a real screen behind it.

```
┌─────────────────────────────┐
│                             │
│        (current tab)        │
│                             │
├───────┬───────┬───────┬─────┤
│ Play  │League │Workshop│ Me │
└───────┴───────┴───────┴─────┘
```

| Tab | Icon idea (drawn, wooden style) | Opens |
|---|---|---|
| **Play** | a tile | Home (today's home screen) |
| **League** | a trophy | League board |
| **Workshop** | a hammer | Carpentry Workshop |
| **Me** | a little badge | Profile (Settings from a gear in its corner) |

- The tab bar **hides during a game** (memorize / rebuild / result) so nothing distracts.
- A **red dot** on League when weekly results are waiting or the week ends soon; on Me when there's something to claim.
- **Overlays** that slide up over any tab: All games drawer, Sign-in sheet, Paywall, Player card, Weekly results ceremony.

### Full screen map

```
Play (Home)
 ├─ All games drawer ── game screens (memorize → rebuild → result)
 ├─ Daily puzzle (later)
 └─ Paywall (when a Premium item is tapped)

League
 ├─ This week (board: podium, standings)
 │    └─ Player card (tap any row)
 ├─ Hall of Fame
 ├─ How the League works
 ├─ League Run (memorize → rebuild → run result)
 ├─ Weekly results ceremony (once after each week)
 └─ Season results ceremony (once every 4 weeks)

Workshop
 └─ (locked state → Paywall)

Me (Profile)
 ├─ Edit name
 ├─ Trophy cabinet
 ├─ Titles (choose which to show)
 ├─ League history
 └─ Settings
      ├─ Account (sign in / out, delete account)
      ├─ Purchases (Premium status, Restore purchases)
      ├─ Notifications
      ├─ Sound & haptics
      ├─ Accessibility (tile symbols)
      ├─ How to play (replay tutorial)
      ├─ Help & contact
      └─ Privacy policy · Terms
```

---

## 3. Who sees what (player states)

Every screen must handle these four states:

| State | How they got here | Sees |
|---|---|---|
| **Guest, Free** | Just installed | Everything free; League board read-only; "Premium" on locked items |
| **Guest, Premium** | Bought Premium without an account | Everything Premium **except playing the League**: League says "Create a free account to join" |
| **Account, Free** | Signed in, didn't buy | Same as Guest Free, plus profile name; progress saved in the cloud |
| **Account, Premium** | Signed in and bought | Everything, including the League |

Plus two conditions on top of any state:
- **Offline:** single-player works; League, profile sync and purchases show "Needs internet".
- **Update required:** if the League rules changed, old versions can't play the League until updated.

---

## 4. Flows (step by step)

### 4.1 First launch
1. Splash (wooden logo).
2. **Tutorial** (about 30 seconds, interactive):
   - "Remember this" → a 2×2 board shows for 5 seconds.
   - "Now build it" → tap tiles to turn them; a hand points at the first one.
   - "Check" → celebration. "That's the whole game."
3. Home. A guest account is created **silently in the background** (no sign-up wall).
4. Notifications are **not** asked yet (see 4.9).

### 4.2 Creating an account (how a user signs up)
**When the app asks:** only when it matters, never on first launch:
- tapping **Play** in the League as a Premium guest,
- tapping **Sign in** in Me or Settings,
- after a purchase: "Create an account so you never lose Premium",
- after reaching 25 stars: a one-time gentle card on Home, "Save your progress".

**The steps:**
1. **Sign-in sheet** slides up:
   ```
   ┌───────────────────────────────┐
   │ Save your progress            │
   │ and join the weekly League    │
   │                               │
   │ [  Continue with Apple  ]     │
   │ [  Continue with Google ]     │
   │ [  Continue with email  ]     │
   │                               │
   │ Not now                       │
   └───────────────────────────────┘
   ```
2. **Apple / Google:** the system's own sign-in window → back in the app, done. **Email:** type email → receive a 6-digit code → type it.
3. **Pick a display name:**
   - Pre-filled suggestion from wooden words + a number (e.g. "OakFox42", "MapleTwirl7"), with a 🎲 button for another.
   - Rules shown under the field: 3–16 letters, numbers or spaces.
   - Checked live: available? allowed? (profanity / reserved words).
4. **Age check (birth year only):**
   - 13 or older → normal.
   - Under 13 → the League shows **only the generated name**, no custom name (child-privacy rules).
5. **Done:** "Welcome, OakFox42!" Everything already on the device (stars, Workshop items, records) **moves into the account**. Nothing is lost.

### 4.3 Signing in on a new phone
1. Fresh install → tutorial → Home (guest).
2. Me → **Sign in** → Apple / Google / email.
3. The cloud save downloads. If the new phone already has some guest progress, both are **merged by keeping the higher value** of each item (never lose stars).
4. Premium comes back automatically (purchase is tied to the store account; "Restore purchases" is there too).

### 4.4 Buying Premium
1. Any locked item (a Shape, a Twist, the Workshop, "Play" in the League) opens the **Paywall**:
   ```
   ┌───────────────────────────────┐
   │        Twirly Tiles Premium   │
   │                               │
   │  ✓ Shapes and Twists (10)     │
   │  ✓ The weekly League          │
   │  ✓ Carpentry Workshop         │
   │  ✓ Unlimited Endless          │
   │  ✓ 5 clues a day              │
   │  ✓ No ads, ever               │
   │                               │
   │  $4.99  $2.99  launch week    │
   │  One-time. Yours forever.     │
   │                               │
   │  [   Get Premium   ]          │
   │                               │
   │  Restore purchases            │
   │  Terms · Privacy              │
   └───────────────────────────────┘
   ```
2. **Get Premium** → the store's own payment sheet (Apple / Google). The app never sees card details.
3. **Success:** a short wooden celebration, "Premium unlocked". The thing they tapped opens.
4. **If they're a guest:** next card offers "Create an account so you never lose Premium" (4.2).
5. **Failure / cancel:** back to the Paywall, no error drama ("Purchase didn't go through. Nothing was charged.").

### 4.5 Joining the League
- **Free player:** League tab shows the real board **read-only**, with "Get Premium to play" in place of the Play button.
- **Premium guest:** "Create a free account to join the League" → sign-in flow (4.2).
- **Premium with account:**
  1. First visit: a one-screen **"How the League works"** (ranks, 3 runs a day, top 5 move up, crowns).
  2. **Start League Run** → they're placed in a division (Bronze at first) → the run starts.
  3. After the run: **Run result** → back to the board, now with their row.

### 4.6 A League Run
1. Round card: "Round 3 of your run" + round timer.
2. Memorize → rebuild → check, **no clues**, leaving the app ends the run (as in Endless today).
3. **Run result:** rounds, total time, "New best this week!" if so, current place in the division (and change, e.g. "↑ 4 places").
4. Buttons: **Back to board** · **Run again** (if attempts left; "2 runs left today").

### 4.7 Weekly results (Sunday after 00:00 UTC)
Shown **once**, the next time the player opens the app:
1. "Week 47 results" → their final place, with the division's top 3.
2. **Outcome:** "Promoted to Silver!" / "You stay in Silver" / "Moved down to Bronze".
3. **Rewards:** crowns flying into the wallet, trophy placed on the shelf, new title ("tap to wear it").
4. Button: **See the new week** → League board.

### 4.8 Season results (every 4 weeks)
Same ceremony, plus: monthly trophy (in the wood of the best rank reached), the season banner, and "New season: everyone moves down one rank. Climb again!"

### 4.9 Notifications permission
Asked **after the first finished League Run** (when it's clearly useful), with the app's own explanation first: "Want a reminder when the week is ending and when results are in?" → then the system prompt. Never on first launch.

### 4.10 Renaming, signing out, deleting the account
- **Rename:** Me → edit name → same rules as 4.2 → one free rename every 30 days ("Next rename in 12 days").
- **Sign out:** Settings → Account → Sign out → "Your progress stays in your account. This phone goes back to a guest."
- **Delete account:** Settings → Account → Delete account → explain what's deleted (name, progress, purchases record; Premium itself stays with the store account) → type "DELETE" to confirm → done. Required by both stores.

### 4.11 Restore purchases
Settings → Purchases → **Restore purchases** (also on the Paywall) → "Premium restored" or "No purchases found for this store account".

---

## 5. Screens in detail

### 5.1 Play (Home)
Today's home, plus:
- **Daily puzzle card** (later): "Today's puzzle" + streak flame + shield count.
- **"Save your progress" card** for guests after 25 stars (dismissable).
- **Trophy shelf** fills as trophies are won (tap → Trophy cabinet).

### 5.2 League board (the missing "board of the leagues")
```
┌───────────────────────────────────┐
│ [Silver badge] Silver League · Div 12   │
│ Ends in 2 days 5 hours            │
├───────────────────────────────────┤
│   LAST WEEK                       │
│      🥈        🥇        🥉        │
│   MapleTwirl  OakFox42  PineBee   │
├───────────────────────────────────┤
│ Runs left today: ●●○              │
│ [      Start League Run      ]    │
├───────────────────────────────────┤
│ This week · Hall of Fame · Rules  │
├───────────────────────────────────┤
│ 1  [badge] CedarKid    R14  1:02.3│
│ 2  [badge] Tilely      R14  1:10.8│
│ …                                 │
│ 5  [badge] Zara        R12  0:58.1│
│ ──────── moves up ────────        │
│ …                                 │
│ 9  [badge] YOU (OakFox) R11 0:47.0│  ← highlighted, pinned to bottom
│ …                                 │       when scrolled away
│ ──────── moves down ──────        │
│ 26 [badge] …                      │
└───────────────────────────────────┘
```
- **Rows:** place, rank badge, name (+ chosen title in small text), rounds, total time.
- **Zones:** a green line after place 5 ("moves up"), a red line before place 26 ("moves down").
- **Your row** is highlighted and stays pinned at the bottom when you scroll away from it.
- **Tap a row** → Player card.
- **Pull down** to refresh; updates live every 30 seconds while open.
- **Empty division** (you're the first): "You're the first in this division. Others join as they play."
- **Free players:** identical board, "Get Premium to play" instead of the Start button.
- **Not placed yet this week:** shows last week's division with "Play your first run to join this week".

### 5.3 Player card (overlay)
Name, rank badge, chosen title, banner, trophy count, best run this week, weeks played. **Report name** link (moderation).

### 5.4 Hall of Fame
A wooden plaque per week: Gold winner(s) worldwide + the winner of your own division. Scroll back through past weeks.

### 5.5 How the League works
Short, illustrated: ranks (Bronze → Gold), 3 runs a day, best run counts, top 5 up / bottom 5 down, crowns 15/10/5, seasons every 4 weeks, no clues, leaving the app ends a run, the week ends Saturday 23:59 UTC ("ends in…" shown on the board).

### 5.6 Me (Profile)
```
┌───────────────────────────────────┐
│ [banner strip]               ⚙    │
│  OakFox42   [Oak badge]   ✎       │
│  "Week 47 Champion"  (title)      │
├───────────────────────────────────┤
│ Trophies  ▸  🏆🏆🥉                │
├───────────────────────────────────┤
│ Stars earned 214   Best rank Silver │
│ Survival best R12 in 1:21.4       │
│ League weeks 6     Wins 1         │
├───────────────────────────────────┤
│ League history ▸                  │
│ Titles ▸                          │
└───────────────────────────────────┘
```
- **Guest version:** "Guest" + **Sign in to save your progress** button where the name would be.

### 5.7 Trophy cabinet
The full collection, shelf by shelf (weekly, monthly), each trophy tappable: "1st, Silver League, Week 47".

### 5.8 Titles
List of earned titles; tap to wear one (shown under your name everywhere). "None" option.

### 5.9 League history
Week by week: rank, division place, outcome (↑ / = / ↓), crowns earned.

### 5.10 Settings
| Section | Items |
|---|---|
| Account | Signed in as … / Sign in · Rename · Sign out · Delete account |
| Purchases | Premium: active / Get Premium · Restore purchases |
| Notifications | Week started · Runs reminder · Week ending · Results ready (each on/off) |
| Sound & haptics | Sounds on/off · Vibration on/off |
| Accessibility | Tile symbols (colorblind help) |
| Help | How to play (replay tutorial) · How the League works · Contact support |
| Legal | Privacy policy · Terms of use |
| About | App version |
| Testing (dev builds only) | Premium switch, currencies, unlock everything |

### 5.11 Paywall
See 4.4. Also reachable from Settings → Purchases.

### 5.12 Workshop
As built; becomes a tab. Locked state's button opens the Paywall.

### 5.13 System screens
- **Offline banner:** "You're offline. Single-player still works."
- **Update required:** "A new version is needed for the League. [Update]".
- **Maintenance:** "The League is being updated. Back soon."
- **Loading:** wooden tray skeletons instead of spinners.

---

## 6. Sounds and haptics (small but missing)
- Tile turn: soft wooden click + light tap vibration.
- Check: correct = warm chime; wrong = dull knock.
- Promotion / trophy: celebratory wooden xylophone run.
- All off-able in Settings.

---

## 7. Build order (app side)

Most of this can be built **before the backend exists**, using fake data, then connected later:

1. **Tab bar + Me tab + Settings** (local: sound, haptics, testing section, legal links placeholders).
2. **Paywall** with a test purchase (replaces the testing Premium switch for normal use).
3. **League board, Player card, Hall of Fame, Rules** using fake data (a sample division of 30).
4. **League Run + Run result** using the existing Endless engine and fake standings.
5. **Weekly / season results ceremonies** (triggered by a testing button).
6. **Tutorial** on first launch.
7. **Sign-in sheet + name picker + age check** (UI first; real sign-in arrives with the backend).
8. **Sounds and haptics.**
9. **Connect to the backend** (league-system.md phases 1–4): real accounts, real divisions, real runs.
10. **Daily puzzle.**
