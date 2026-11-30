# Sign in / create account: the flow, what was broken, and the fixes

## The flow we want

1. A player opens the app. They are a **guest** (an anonymous account the app makes on first launch), so their progress is already stored on the server under that guest.
2. They tap **Sign in or create an account** (Home bar, Me tab, League board or Settings).
3. They choose **Continue with email** and type their email.
4. The server checks the email:
   - **New email:** "Welcome! We sent a code to create your account." The **guest account itself** becomes the new account (same id), so everything stays: stars, items, progress, purchases, Daily streak. Then they pick a name and enter a birth year.
   - **Existing email:** "Welcome back! We sent a code to sign in." After the code, the app switches to that account and **brings in everything the guest had**: the save (stars, items, progress), purchases, Daily results and streak. The empty guest account is then deleted.
5. The app shows it right away: "You're signed in" and the Me tab with their name, rank and trophies. The guest bar on Home is gone.

### Why an existing account still needs a code

Signing in to an existing account by typing the email alone would let **anyone** who knows (or guesses) an email take over that account, with its purchases. The code proves the person owns the email. It's one extra step, the same as every other game and app. The difference between "new" and "existing" is the message ("create your account" vs "welcome back") and what happens after the code.

## Checks

| # | Check | How |
|---|---|---|
| 1 | The email box and the code box are visible above the keyboard on a phone | Open the sheet on a phone, tap Continue with email |
| 2 | A new email turns the guest into the account (same id), keeping the save | Local test script + app test |
| 3 | An existing email signs in to that account | Local test script + app test |
| 4 | Existing email: the guest's save, purchases, Daily results and streak move to the account | Local test script |
| 5 | Nobody can pull another player's guest data into their account | The move needs a one-time token that only the guest itself can create |
| 6 | After either path the app shows the name, not "Guest", without restarting | App test |
| 7 | An email confirmed outside the app (tapping a link) is still noticed | The app reloads the account from the server |
| 8 | The code email has a 6-digit code | `supabase/templates/code.html` in the dashboard (done) |

## What was broken

1. **The email step was hidden on phones.** The sign-in sheet was made short, so it sits at the bottom of the screen, and the keyboard opens over it. The email box was under the keyboard. *(Introduced 2026-11-30, when the sheet was shortened.)*
2. **The app trusted an out-of-date copy of the account.** It used the session saved on the phone instead of asking the server, so after the email was confirmed it could still say "guest". *(Fixed 2026-11-30 in `src/account.ts`: `refresh()` asks the server.)*
3. **Signing in to an existing account left the guest's server data behind.** The app merged the local save into the account, but purchases, Daily results and the streak stayed on the abandoned guest.
4. **The app didn't say whether the email was new or known**, so it wasn't clear what was happening.
5. **An account with an email but no name counted as a guest**, with nothing asking to finish it. *(Fixed 2026-11-30: Home shows "Finish".)*

6. **The main cause: the cloud database refused the app.** The Supabase logs showed "permission denied for table profiles / entitlements / streaks / daily_results / game_saves". Newer cloud projects don't give the app's roles access to tables automatically (the local Supabase does). So after signing in, the app could never read the name or anything else, and stayed a guest. *(Fixed 2026-11-30: `20261130010000_table_grants.sql`. Reproduced locally by removing the permissions; the fix makes every check pass again.)*

## Fixes

| # | Fix | Where |
|---|---|---|
| 1 | The sheet moves up above the keyboard; the email and code boxes focus by themselves | `src/Sheet.tsx`, `src/SignIn.tsx` |
| 2 | After "Send code", the sheet says "Welcome back" (existing) or "Create your account" (new) | `src/SignIn.tsx`, `src/account.ts` |
| 3 | Existing email: before switching, the guest asks the server for a one-time **merge token**; after the code, the account hands the token back and the server moves the guest's purchases, Daily results, streak, grants and save, then deletes the guest | `supabase/migrations/20261130000000_guest_merge.sql`, `src/account.ts` |
| 4 | The app merges the guest's local save into the account's save as soon as the account changes (already in place), then shows "You're signed in" and the Me tab | `App.tsx` |

### What "moves" means for each kind of data

| Data | Rule when both the guest and the account have some |
|---|---|
| Save (stars, items, progress, trophies) | The app's existing merge: keep the higher value of each thing |
| Premium / Plus | The account keeps whatever it has, plus anything the guest bought |
| Purchase history | All moved to the account |
| Daily results | The guest's days are added where the account has none |
| Streak | The better one is kept; shields are added up (max 2) |
| Unclaimed gifts (grants) | Moved to the account |

## Test results (2026-11-30, local Supabase in Docker)

The real app (web, pointed at the local server) and a script, with codes read from the local test mailbox:

- **New email:** guest with 77 stars → "New here? Welcome!" → code → pick name → birth year → "You're signed in" → Me tab shows the name and "Signed in with email", 77 stars kept. ✔
- **Existing email:** signed out (new guest with 120 stars) → same email → "Welcome back!" → code → no name step → "Welcome back!" → Me tab shows the same name, 120 stars kept. ✔
- **Server, existing email:** guest with Premium, a 4-day streak and a Daily result → signs in → all three are on the account, the guest is deleted, the token can't be used twice. ✔
- **Email confirmed outside the app:** the app sees the account as signed in after reloading it from the server. ✔
- **Not tested here:** the keyboard on a real iPhone/Android (check 1). Test it on your phone.

## Cloud check (2026-11-30)

A throwaway guest on the cloud project (deleted afterwards): reading profiles, entitlements, streaks, Daily results and the save all work, and the guest-merge function is installed. ✔ Both SQL files are applied.

**Status: everything in this plan is built.** Left to check by hand: signing in on a real phone (the keyboard, and the whole flow against the cloud).

## Server change to apply

Run these in the cloud project, each in a **new query**: **Supabase → SQL Editor → New query → paste → Run**.

1. `supabase/migrations/20261130010000_table_grants.sql` (the permissions: without it nothing works)
2. `supabase/migrations/20261130000000_guest_merge.sql` (carrying a guest into an existing account)
