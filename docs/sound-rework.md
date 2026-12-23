# Sound rework

Decided on 2026-12-23, branch `try/sound-rework`. It replaces the Check and star sounds in
[sounds-and-goals-plan.md](sounds-and-goals-plan.md) and [sound-sync-plan.md](sound-sync-plan.md).

**The decision:** the game keeps its original sounds. Only Check changes: **one simple note, by stars**, a low
note when it went wrong, and a crowd shouting "hooray" for three stars.

## What Check plays

| Result | Sound | Also |
|---|---|---|
| No stars | `incorrect`: one low, muffled note that sinks a little | A "not quite" buzz |
| 1 or 2 stars | `correct`: one marimba note | A happy buzz |
| 3 stars | The same `correct` note, then `hooray` when the tiles finish | A happy buzz, and confetti with the hooray |
| An Echo step you got right | The same `correct` note | A happy buzz |
| A cleared Endless or League round (no stars there) | One note, a step higher each round (`right0` to `right13`) | A happy buzz |
| Endless or League run over | `incorrect` | A "not quite" buzz |

**The rule:** sounds never overlap. A tap on Check plays one sound. The hooray starts after it, and a
Daily shield, streak or gift sound waits until both are over (`playInTurn()` in `src/sound.ts`).

The code: `starSound()` and `runNote()` in `src/reveal.ts` choose the sound, `resultFeedback()` in
`src/feedback.ts` plays it.

**Removed:** `check`, `wrong`, `perfect`, `nearMiss`, `star2` and `star3`. The old `star1` is now called
`correct`. Settings' "Play a test sound" plays `correct` too.

**The hooray** is a real crowd: [hooray.wav](https://freesound.org/people/Vesperia94/sounds/403057/) by
Vesperia94, CC0 (free to use, no credit needed). Shortened from 5 to 2.3 seconds and levelled.

## Tried and rejected

| Try | What | Verdict |
|---|---|---|
| 1 | Soft single notes on recorded marimba, woodblock and vibraphone | "All of them are pretty bad" |
| 2 | Three game styles: Bubbly, Magic and Arcade | Arcade got the vote on the page, then "keep the old one" |
| 3 | Clapping with the confetti, made with code | Replaced by the hooray |

So don't replace the other effects without asking first.

## Known leftovers

- **"I've got it"** plays the button tap and the whoosh at the same moment.
- **The heartbeat** (last 3 seconds of looking) is 59 Hz. Phone speakers barely play it.
- **The music** is unchanged. Its sound quality is low (22 kHz), and most of it is too deep for a phone
  speaker.
