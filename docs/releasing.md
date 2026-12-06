# Releasing a new version

Everything runs on GitHub's and Expo's computers; nothing needs installing on your own.
You test every change on a **test app** before players get it.

| Workflow (GitHub → Actions) | Starts | What it does |
| --- | --- | --- |
| **Check** | every push | Typecheck, lint, tests, database migrations. |
| **Send to test app** | by itself, after Check passes on `main` | Sends the change to the test app only (`preview` channel). |
| **Publish to players** | only when you click **Run workflow** | Copies the update you tested, unchanged, to the store app (`production` channel). |
| **Build app** | only when you click **Run workflow** | Builds a new test APK, or a new store version sent to Google Play as a draft. |

## One-time setup

1. **Expo token.** Sign in at [expo.dev](https://expo.dev) → Account settings → Access tokens →
   create one named `github`. Then on GitHub: the repo → Settings → Secrets and variables → Actions →
   **New repository secret**, name `EXPO_TOKEN`, paste the token.
2. **Test app.** GitHub → Actions → **Build app** → Run workflow → *Test app*. When Expo emails you
   (10–30 minutes), open the link on your Android phone and install the APK. It sits next to the
   store version.
3. **Store submits** (only for *Store app* builds): Expo needs a Google Play service-account key to
   upload for you. Add it once at expo.dev → your project → Credentials → Android. Without it the
   build still finishes, and you can upload the `.aab` in Play Console yourself.

## Every change

1. Push to `main` (or merge a pull request).
2. Wait for **Check** and then **Send to test app** to go green in the Actions tab.
3. Open the test app on your phone, close it, and open it again. It downloads the update on the first
   open and shows it on the next one.
4. Happy with it? Actions → **Publish to players** → Run workflow. Leave the box empty to publish the
   newest test update, or paste an *Update group* id from an earlier **Send to test app** summary to
   publish that one. Players get exactly what you tested.
5. Not happy? Don't publish. Fix it and push again; players never see the broken version.

## Trying something out (only you see it)

1. Put the change on its own branch (for example `try/2x2-board`) and push that branch, not `main`.
2. Actions → **Send to test app** → Run workflow → pick your branch in the *Use workflow from* menu.
3. Open the test app (close and reopen it twice) and try it.
4. Like it? Merge the branch into `main`; it then goes through the steps above.
   Don't? Delete the branch. Your next push to `main` puts the test app back on the real game.

Updates from any branch other than `main` are labelled `[experiment: <branch>]`, and **Publish to
players** skips them when its box is empty, so a try-out can't reach players by accident. To publish
one anyway, paste its *Update group* id into the box.

## When an update isn't enough

Updates carry the game's code, screens, text, images and sounds. A **new build** is needed when you:

- add or upgrade a library with native code, or change the Expo SDK;
- change native settings in `app.json` (icon, permissions, package name, plugins);
- change `version` in `app.json`.

Updates only reach builds with the same `version` (`runtimeVersion` policy `appVersion`). After a
`version` change, build both a new test app and a new store app, or the old ones stop getting updates.

Store builds land on Google Play's **Internal** track as a **draft** (`eas.json` → `submit`), so you
still release them yourself in Play Console.
