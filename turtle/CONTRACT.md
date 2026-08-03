# Technical Contract (internal)

The integration spec every builder codes against. Modules are plain browser
globals (no bundler, no imports) attached to a single namespace `TW` so they
can be developed as separate files and inlined into one self-contained
`index.html` at ship time. Vanilla JS, one `<canvas>`, no frameworks, no
external hosts (Artifact CSP forbids them). Must run by opening the file.

```
window.TW = {
  STORY,        // from js/story.js   — content + beat data (no DOM, no canvas)
  Render,       // from js/render.js  — all canvas drawing
  Engine,       // from js/engine.js  — state machine, input, gate, unlock, save
  Audio,        // from js/audio.js   — WebAudio ambient (optional, off by default)
}
```

The **Engine** owns the loop and the source of truth. It calls **Render** and
**Audio** each frame with a read-only `world` object, and reads content from
**STORY**. Builders never reach across modules except through the shapes below.

---

## 1. STORY  (js/story.js)  — narrative part

Pure data + tiny pure helpers. No DOM, no canvas, no timers.

```js
TW.STORY = {
  meta: { title, subtitle, unlockCode: "keepbasking" },

  // Ordered scenes = the 8 Story Circle beats (some beats span >1 scene).
  scenes: [
    {
      id: "bog_dawn",
      beat: 1,                     // 1..8 Story Circle beat
      revealLevel: 0,              // 0..5 slow-burn gate (see BIBLE)
      title: "",                   // optional on-screen chapter label ("" = none)
      env: "bog",                  // render environment key (see Render §2)
      light: 0.06,                 // baseline warmth 0(cold)..1(gold) for this scene
      traverse: 1.0,               // journey distance to clear this scene (progress units)
      // Lines surface as the player advances progress across the scene.
      // at: 0..1 fraction of this scene's traverse when the line appears.
      lines: [
        { at: 0.15, text: "There is more log than a turtle needs.", who: "self" },
        // who: "self" (interior), "frog", "heron", "beaver", "crow", "fen"
      ],
      // Optional characters present in the scene for Render (see Render §3).
      cast: [],                    // e.g. ["frog"] , ["heron"]
      // Optional scene-specific flags Render/Audio may read.
      fx: { rain: 0, mono: 0 },    // rain 0..1, monochrome 0..1
    },
    // ...restless, leave_bog, reeds_frog, stream, heron, find_pool, storm, return, log_gold
  ],

  // Pure helper: given a sceneId + progress(0..1), return lines that should be
  // visible now (cumulative, deduped by index). Deterministic, no state.
  linesUpTo(sceneId, progress) => [ {text, who, at}, ... ],
};
```

Requirements:
- Cover all 8 beats in order; realize every scene named in BIBLE §"Story Circle".
- Respect the reveal schedule (revealLevel monotonic non-decreasing; the friend's
  name "Fen" must not appear in any line before scene `find_pool`).
- `light` values trace COLD→GOLD with the dip at `storm` (see BIBLE arc).
- Total word count sparse: aim ~40–90 words per scene max, most far less.
- Every `who` other than "self" must be a character the Render part draws.

## 2. Render  (js/render.js)  — visual part

All drawing. No game state of its own beyond caches. Pure function of inputs.

```js
TW.Render = {
  init(canvas) {},                 // grab ctx, set up offscreen/caches
  resize(w, h, dpr) {},            // handle DPR + responsive layout

  // Called every frame by Engine. `world` is READ-ONLY:
  draw(world) {},

  // world = {
  //   t,            // ms timestamp
  //   dt,           // ms since last frame
  //   scene,        // current STORY scene object
  //   env,          // scene.env ("bog","wetland","stream","pool","storm","log")
  //   progress,     // 0..1 through current scene's traverse
  //   light,        // 0..1 CURRENT ambient warmth (scene baseline + player warmth)
  //   warmth,        // 0..1 transient bloom from recent tickles (decays)
  //   touches,      // [{x,y,age}] recent tickle points for ripples (age ms)
  //   turtle,       // {x,y, facing, gait} normalized 0..1 stage coords
  //   cast,         // [{who, x,y, state}] characters present
  //   fx,           // {rain,mono} 0..1
  //   reduceMotion, // bool
  // }

  // Map a normalized light 0..1 to the ambient color (COLD->GOLD lerp).
  lightColor(v) => "rgb(...)",
};
```

Requirements:
- **Minimalist vector, Florence-like:** flat shapes, limited palette (BIBLE
  tokens), generous negative space, deliberate composition, gentle secondary
  motion (reeds sway, water shimmer, breath). Code-drawn only.
- Painted-turtle read: dark domed shell, red-orange marginal scutes (`--blood`
  sparingly), yellow skin stripes. Readable silhouette at small size.
- Draw all environments: `bog, wetland, stream, pool, storm, log`.
- Draw all characters used by STORY: `frog, heron, beaver, crow, fen` (Fen only
  in memory/flash + final open place). Distinct silhouettes.
- The warmth bloom: a soft radial gold glow around the turtle scaled by
  `world.warmth`; tickle `touches` emit expanding warm ripples.
- Ambient light: everything tinted by `lightColor(world.light)`; storm pushes
  `fx.mono` toward desaturated cold. End state = full low-gold sun on water.
- Honor `reduceMotion` (still, no parallax churn) and DPR crispness.
- Target 60fps on a phone; no allocations in the hot path where avoidable.

## 3. Engine  (js/engine.js)  — interaction/systems part

Owns state, loop, input, the gate, unlock, persistence. The integrator wires it.

```js
TW.Engine = {
  init({ canvas, story, render, audio }) {},  // start everything
  // internal: rAF loop builds `world` and calls render.draw(world), audio.update(world)

  // Input: pointer/touch anywhere = a "tickle" (give warmth).
  //  - adds a touch ripple at (x,y), bumps `warmth`, advances progress a step,
  //    nudges baseline light up a hair (persistent, tiny).
  //  - forgiving: rapid taps ok; holding = gentle continuous warmth.
  // Progress advances ONLY from player warmth (never auto-scrolls the story).

  // Daily gate:
  //  - GATE_SECONDS = 30 play-seconds per calendar day (local date key).
  //  - persist { lastDate, secondsUsedToday, sceneIndex, sceneProgress, lightBaseline, seen[] }.
  //  - when the day's budget hits 0, ease to a calm gate screen, save at the
  //    nearest line/beat boundary, show "come back tomorrow".
  //  - FREE PLAY: passphrase "keepbasking" (title or gate input) OR ?free=keepbasking
  //    lifts the limit for this browser (persist a flag). Also a hidden reset.
  // Title + gate + end are Engine-drawn overlays (DOM or canvas) in-world/calm.
};
```

Requirements:
- localStorage keys namespaced `tw:` . Degrade gracefully if storage blocked.
- The 30s counts *active play* (visible + interacting), not idle on the gate.
- Never punish; the gate is calm and in-world. Unlock must be easy for Matto.
- Respect `prefers-reduced-motion`; expose `world.reduceMotion`.
- Pointer + touch + keyboard (space = tickle) for accessibility.

## 4. Audio  (js/audio.js)  — audio/atmosphere part

WebAudio only (no files). **Off by default** (iOS reliability + consent). A
small unobtrusive sound toggle; first gesture resumes context.

```js
TW.Audio = {
  init() {},                       // build graph lazily on first enable
  setEnabled(on) {},
  update(world) {},                // shift bed by world.light / env / fx.rain
  tickle(x, y, warmth) {},         // tiny warm chime/plip on touch
};
```

Requirements:
- Ambient bog bed that tracks the arc: cold/hollow at low `light`, warmer/
  fuller toward gold; rain/wind rises with `fx.rain` in the storm; a soft warm
  tone blooms with the ending. Tickles give a gentle water-plip/chime.
- Everything synthesized (oscillators/noise/filters). No external assets.
- Must never block or error when audio is unavailable; core loop independent.

---

## Integration & build

- Dev: `index.html` loads `js/story.js`, `js/render.js`, `js/audio.js`,
  `js/engine.js` (in that order), then boots Engine on `DOMContentLoaded`.
- Ship: modules inlined into one self-contained `index.html` (Cloudflare + a
  body-only copy for the Artifact). No external hosts anywhere.
- Contract stability: builders may ADD fields to `world`/scene objects but must
  not remove or repurpose the ones above. Flag any needed contract change to the
  integrator rather than diverging silently.
```
