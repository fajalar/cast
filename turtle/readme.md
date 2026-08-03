# The Warmth He Kept

A quiet, slow-burn narrative game in the guise of a toy. A painted turtle has
killed his friend, Fen, and leaves his bog to walk it off. You tap (or click, or
press space) to *tickle* him: each touch gives a little warmth that blooms gold
and coaxes him onward. The catch the whole piece turns on: **warmth is the exact
thing he took from Fen** and it's the thing you keep giving him.

Real-world equivalents it was built to stand beside: *Firewatch* (restraint),
*Life Is Strange* (consequence), *Florence* (mechanic-as-metaphor).

## Premise, grounded in real turtle behavior

Basking is survival for an ectotherm: a painted turtle must haul out into the sun
to stay alive, and turtles genuinely bite and shove each other off logs for the
warm places. In a hard early cold snap, over the last patch of sun on the log, he
shoved Fen into the black water; a chilled turtle goes torpid and drowns. He got
the sun. He lived. The reveal of what he did is metered slowly across the journey.

## Structure

Dan Harmon's Story Circle, eight beats, ten scenes: the bog → restlessness →
leaving → the reeds (a frog) → the stream crossing → the heron → the still pool
(the confession, and Fen's name) → the storm (the low point) → the turn back →
the log in full gold, where he takes the warm place and leaves the other open.

The ambient light is the emotion: it lerps COLD steel-blue (grief) → GOLD
(forgiveness), dipping to near-monochrome in the storm. The synth soundscape
resolves an open fifth into a warm triad along the same arc.

## Playing it

- **30 seconds per day.** By design: grief keeps the time it keeps; you return a
  little each day and the journey unfolds over a couple of weeks of small visits.
  Progress saves at natural boundaries (and on tab close / backgrounding).
- **Full playthrough / unlock.** Type the passphrase **`keepbasking`** on the
  title or the daily-rest screen to lift the limit and play straight through
  (~8–12 min). The URL form `?free=keepbasking` also works, and `?reset=1` wipes
  saved progress for testing.
- **Sound** is off by default (tap *sound* to enable; synthesized, no files).
- Works with tap, click, drag (a continuous stroking warmth), or the space bar.

## Build

Plain HTML/CSS/JS, one `<canvas>`, no framework, no build step to run it: open
`index.html`. Modules live in `js/` (`story`, `render`, `engine`, `audio`) and
are wired together per `CONTRACT.md`; `BIBLE.md` holds the creative spec.

`build_artifact.cjs` inlines the four modules into a single self-contained page:
`artifact.html` (a body-only fragment used for the shareable Artifact) and
`dist/index.html` (a full standalone page). Run `node build_artifact.cjs` after
changing any source file.
