/* audio.js — synthesized WebAudio atmosphere for "The Warmth He Kept".
 * No external files: every sound is oscillators + filtered noise, built once
 * into a small persistent graph and only ever *automated* per frame (no node
 * churn in the hot path). Off by default. Never throws, never blocks the
 * core loop — every public entry point is a defensive no-op when audio is
 * unavailable, disabled, or not yet built.
 *
 * DESIGN — a bog that breathes, not a drone that loops:
 *  - PAD: an open fifth (root+fifth, detuned into a slow beat) reads as
 *    hollow/ambiguous at low `light`. As light rises the beat narrows to
 *    stillness and a major third + octave fade in — the same notes resolve
 *    from an unsettled open interval into a warm triad. That resolution IS
 *    the COLD->GOLD arc, felt harmonically rather than just in volume.
 *  - WATER: pink-noise through a lowpass, breathing on a slow sub-audio LFO
 *    (bog water lapping). Level/brightness vary a little by environment.
 *  - WIND/RAIN: a second pink-noise voice through a bandpass whose center
 *    and gain track `fx.rain`; a slow random "gust" wander keeps the storm
 *    alive instead of static hiss.
 *  - LIFE: sparse, environment-flavored blips (reed creak / insect chirp /
 *    water drip / soft bird) scheduled at random intervals — present and
 *    quiet in the wetland, hushed by grief at low light, silenced by rain.
 *  - WARM BLOOM: a soft consonant tone that only wakes once light passes
 *    ~0.5, blooming slowly through `return` into `log_gold`.
 *  - TICKLE: a short watery plip, pitch drawn from the pad's own pentatonic
 *    (so taps sound musically "in the world"), randomized so rapid taps
 *    feel organic, brightened subtly by warmth. Always ramped, never a
 *    hard gain step.
 *  - Stereo width (pad/water/rain pan spread) narrows toward `fx.mono` —
 *    the storm loses its air of space along with its colour.
 */
(function (TW) {
  "use strict";

  var actx = null, built = false, ready = false, enabled = false;
  var suspendTimer = null;

  // top of chain
  var mix = null, comp = null, master = null;

  // pad (drone chord)
  var padBus = null, padFilter = null;
  var pad = null; // { rootA,rootB,fifthA,fifthB,octave,third,shimmer : {osc,gain[,panner]} }

  // water bed
  var waterSrc = null, waterFilter = null, waterBus = null, waterLfo = null, waterLfoGain = null;

  // rain / wind bed
  var rainSrc = null, rainFilter = null, rainBus = null;
  var gustOffset = 0, nextGustTime = 0;

  // warm bloom
  var warmOsc = null, warmFilter = null, warmGain = null;

  // shared buffers for one-shot voices
  var dropBuffer = null;

  // life scheduler (reed/insect/drip/bird)
  var nextLifeTime = 0;

  // panners we narrow toward mono
  var panners = []; // [{node, base}]

  var PENTA = [220.00, 246.94, 277.18, 329.63, 369.99, 440.00]; // A major-pentatonic, matches pad root A

  var ENV = {
    bog:     { water: 0.045, cutoff: 900,  lifeRate: 0.045, lifeType: "creak" },
    wetland: { water: 0.065, cutoff: 1200, lifeRate: 0.10,  lifeType: "chirp" },
    stream:  { water: 0.11,  cutoff: 1400, lifeRate: 0.08,  lifeType: "chirp" },
    pool:    { water: 0.035, cutoff: 1000, lifeRate: 0.035, lifeType: "drip" },
    storm:   { water: 0.03,  cutoff: 500,  lifeRate: 0.0,   lifeType: "creak" },
    log:     { water: 0.055, cutoff: 1300, lifeRate: 0.075, lifeType: "bird" }
  };
  var ENV_DEFAULT = ENV.bog;

  // ---------- tiny helpers ----------
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function smoothstep(v, a, b) {
    if (a === b) return v < a ? 0 : 1;
    var t = clamp01((v - a) / (b - a));
    return t * t * (3 - 2 * t);
  }
  function randRange(lo, hi) { return lo + Math.random() * (hi - lo); }
  function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }

  // Per-stage swell for the background pad: near-silent at a stage's start,
  // winds up over the first stretch, holds a brief plateau, then winds down
  // toward the stage's end. Keyed to per-scene `progress` (0..1) so the drone
  // breathes with each leg of the journey instead of droning constantly.
  function stageSwell(p) {
    var up = smoothstep(p, 0.06, 0.46);
    var down = 1 - smoothstep(p, 0.60, 0.98);
    return Math.min(up, down);
  }

  function safe(fn) { try { fn(); } catch (e) {} }

  function makePinkBuffer(seconds) {
    var len = Math.max(1, Math.round(actx.sampleRate * seconds));
    var buf = actx.createBuffer(1, len, actx.sampleRate);
    var d = buf.getChannelData(0);
    // Paul Kellet's refined pink noise — soft, natural, no harsh hiss.
    var b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (var i = 0; i < len; i++) {
      var white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      var pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
      b6 = white * 0.115926;
      d[i] = pink * 0.11;
    }
    return buf;
  }

  function makeWhiteBuffer(seconds) {
    var len = Math.max(1, Math.round(actx.sampleRate * seconds));
    var buf = actx.createBuffer(1, len, actx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  function mkPanner(basePan) {
    try {
      var p = actx.createStereoPanner();
      p.pan.value = basePan;
      panners.push({ node: p, base: basePan });
      return p;
    } catch (e) { return null; }
  }

  function chain(nodes) {
    for (var i = 0; i < nodes.length - 1; i++) {
      if (nodes[i] && nodes[i + 1]) nodes[i].connect(nodes[i + 1]);
    }
  }

  // ---------- lifecycle ----------
  function init() {
    if (actx) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      actx = new AC();
    } catch (e) { actx = null; }
  }

  function buildGraph() {
    if (built || !actx) return;
    built = true;
    try {
      mix = actx.createGain(); mix.gain.value = 1.0;
      comp = actx.createDynamicsCompressor();
      comp.threshold.value = -22; comp.knee.value = 22; comp.ratio.value = 3;
      comp.attack.value = 0.02; comp.release.value = 0.3;
      master = actx.createGain(); master.gain.value = 0.0;
      chain([mix, comp, master]);
      master.connect(actx.destination);

      buildPad();
      buildWater();
      buildRain();
      buildWarm();

      dropBuffer = makeWhiteBuffer(0.18);

      var now = actx.currentTime;
      nextLifeTime = now + randRange(2, 5);
      nextGustTime = now + randRange(1.5, 3.5);

      ready = true;
    } catch (e) {
      ready = false;
    }
  }

  function buildPad() {
    padBus = actx.createGain(); padBus.gain.value = 0.55;
    padFilter = actx.createBiquadFilter(); padFilter.type = "lowpass"; padFilter.frequency.value = 500;
    chain([padBus, padFilter, mix]);

    function voice(freq, type, gainVal, panBase) {
      var o = actx.createOscillator(); o.type = type; o.frequency.value = freq;
      var g = actx.createGain(); g.gain.value = gainVal;
      var p = mkPanner(panBase || 0);
      if (p) chain([o, g, p, padBus]); else chain([o, g, padBus]);
      o.start();
      return { osc: o, gain: g };
    }

    pad = {
      rootA: voice(55.00, "sine", 0.11, -0.18),
      rootB: voice(55.00, "sine", 0.11, 0.18),
      fifthA: voice(82.41, "sine", 0.085, -0.30),
      fifthB: voice(82.41, "sine", 0.085, 0.30),
      octave: voice(110.00, "triangle", 0.0, -0.10),
      third: voice(138.59, "triangle", 0.0, 0.10),
      shimmer: voice(220.00, "sine", 0.0, 0.0)
    };
  }

  function buildWater() {
    var pink = makePinkBuffer(2.2);
    waterSrc = actx.createBufferSource(); waterSrc.buffer = pink; waterSrc.loop = true;
    waterFilter = actx.createBiquadFilter(); waterFilter.type = "lowpass"; waterFilter.frequency.value = 900; waterFilter.Q.value = 0.4;
    waterBus = actx.createGain(); waterBus.gain.value = 0.045;
    var p = mkPanner(-0.12);
    if (p) chain([waterSrc, waterFilter, waterBus, p, mix]); else chain([waterSrc, waterFilter, waterBus, mix]);
    waterSrc.start();

    // slow lapping breath — additive modulation straight onto the gain param
    waterLfo = actx.createOscillator(); waterLfo.type = "sine"; waterLfo.frequency.value = 0.085;
    waterLfoGain = actx.createGain(); waterLfoGain.gain.value = 0.014;
    waterLfo.connect(waterLfoGain); waterLfoGain.connect(waterBus.gain);
    waterLfo.start();
  }

  function buildRain() {
    var pink = makePinkBuffer(2.2);
    rainSrc = actx.createBufferSource(); rainSrc.buffer = pink; rainSrc.loop = true;
    rainFilter = actx.createBiquadFilter(); rainFilter.type = "bandpass"; rainFilter.frequency.value = 500; rainFilter.Q.value = 0.6;
    rainBus = actx.createGain(); rainBus.gain.value = 0.0;
    var p = mkPanner(0.14);
    if (p) chain([rainSrc, rainFilter, rainBus, p, mix]); else chain([rainSrc, rainFilter, rainBus, mix]);
    rainSrc.start();
  }

  function buildWarm() {
    warmOsc = actx.createOscillator(); warmOsc.type = "sine"; warmOsc.frequency.value = 277.18; // C#4 — the pad's third, an octave up: the resolution glowing
    warmFilter = actx.createBiquadFilter(); warmFilter.type = "lowpass"; warmFilter.frequency.value = 1200;
    warmGain = actx.createGain(); warmGain.gain.value = 0.0;
    chain([warmOsc, warmFilter, warmGain, mix]);
    warmOsc.start();
  }

  function setEnabled(on) {
    enabled = !!on;
    if (!actx) return;
    safe(function () {
      if (suspendTimer) { clearTimeout(suspendTimer); suspendTimer = null; }
      if (enabled) {
        if (actx.state === "suspended") actx.resume();
        buildGraph();
        if (!ready) return;
        var now = actx.currentTime;
        master.gain.setTargetAtTime(0.62, now, 0.7);
        nextLifeTime = now + randRange(1.5, 3);
      } else {
        if (!ready) return;
        var now2 = actx.currentTime;
        master.gain.setTargetAtTime(0.0, now2, 0.5);
        // let the fade finish, then park the context to save CPU/battery.
        suspendTimer = setTimeout(function () {
          safe(function () { if (actx && actx.state === "running") actx.suspend(); });
        }, 900);
      }
    });
  }

  // ---------- per-frame automation (no allocation, no node creation) ----------
  function update(world) {
    if (!actx || !enabled || !ready || !world) return;
    safe(function () {
      var now = actx.currentTime;
      var light = clamp01(world.light || 0);
      var warmth = clamp01(world.warmth || 0);
      var rain = clamp01((world.fx && world.fx.rain) || 0);
      var mono = clamp01((world.fx && world.fx.mono) || 0);
      var progress = clamp01(world.progress || 0);
      var env = ENV[world.env] || ENV_DEFAULT;

      // ---- pad: open interval -> resolved triad as light rises ----
      var beat = (1 - light) * 6.5; // cents of detune: wide/unsettled when cold, still when gold
      pad.rootB.osc.detune.setTargetAtTime(beat, now, 1.5);
      pad.fifthB.osc.detune.setTargetAtTime(beat * 0.8, now, 1.5);
      pad.octave.gain.gain.setTargetAtTime(light * 0.07, now, 1.4);
      pad.third.gain.gain.setTargetAtTime(smoothstep(light, 0.15, 0.65) * 0.10, now, 1.6);
      pad.shimmer.gain.gain.setTargetAtTime(light * light * 0.05 + warmth * 0.025, now, 0.8);
      padFilter.frequency.setTargetAtTime(320 + light * 1900 - rain * 250, now, 1.4);
      // Quieter than before, and no longer a constant bed: a slow per-stage
      // swell (up at the start, down toward the end) rides on a small floor so
      // the drone recedes instead of sitting on top of everything. Long time
      // constant = gentle, unhurried build/decay across each leg.
      var swell = stageSwell(progress);
      var padLevel = (0.07 + 0.22 * swell) * (0.9 + light * 0.22) + rain * 0.04;
      padBus.gain.setTargetAtTime(padLevel, now, 2.6);

      // ---- water bed: quiet lapping, brighter/fuller in moving water ----
      waterFilter.frequency.setTargetAtTime(env.cutoff * (0.7 + light * 0.3), now, 1.0);
      waterBus.gain.setTargetAtTime(env.water * (0.8 + light * 0.4), now, 1.0);

      // ---- rain/wind: rises with fx.rain, wanders like real gusts ----
      if (now >= nextGustTime) {
        gustOffset = randRange(-260, 320);
        nextGustTime = now + randRange(1.6, 4.2);
      }
      rainFilter.frequency.setTargetAtTime(480 + rain * 1700 + gustOffset * rain, now, 0.6);
      rainBus.gain.setTargetAtTime(rain * rain * 0.5, now, 0.55);

      // ---- warm bloom: only wakes past mid-light, blooms slowly ----
      var bloom = Math.max(0, light - 0.5) * 0.45 + warmth * 0.05;
      warmGain.gain.setTargetAtTime(bloom, now, 1.6);
      warmFilter.frequency.setTargetAtTime(900 + light * 900, now, 1.5);

      // ---- stereo width narrows toward monochrome/storm ----
      var widthK = 1 - mono * 0.85;
      for (var i = 0; i < panners.length; i++) {
        panners[i].node.pan.setTargetAtTime(panners[i].base * widthK, now, 0.8);
      }

      // ---- sparse life texture: rare, environment-flavored, hushed by rain/grief ----
      if (env.lifeRate > 0 && rain < 0.35 && now >= nextLifeTime) {
        spawnLife(env.lifeType, light, warmth);
        var base = 1 / env.lifeRate;
        var quiet = 1 + (1 - light) * 1.6 + rain * 4; // sparser when cold or wet
        var hurry = 1 - progress * 0.1;
        nextLifeTime = now + base * quiet * hurry * randRange(0.65, 1.5);
      } else if (rain >= 0.35) {
        // keep the scheduler from bursting the instant the storm passes
        nextLifeTime = Math.max(nextLifeTime, now + 1.2);
      }
    });
  }

  // ---------- one-shot voices (self-cleaning; never accumulate) ----------
  // `sources` = nodes that need .stop() (oscillators/buffer sources).
  // `allNodes` = every node created for this voice (sources + filters +
  // gains + panner) — every one of them gets disconnected once the voice
  // truly ends, so the persistent graph never grows. If a panner was
  // allocated for this voice it is also removed from the shared `panners`
  // list that `update()` narrows toward mono, so that list stays bounded
  // to the pad/water/rain panners plus whatever voices are briefly alive.
  function endVoice(sources, allNodes, stopAt, panNode) {
    var cleaned = false;
    function cleanup() {
      if (cleaned) return; cleaned = true;
      for (var j = 0; j < allNodes.length; j++) {
        try { allNodes[j].disconnect(); } catch (e) {}
      }
      if (panNode) {
        for (var k = 0; k < panners.length; k++) {
          if (panners[k].node === panNode) { panners.splice(k, 1); break; }
        }
      }
    }
    for (var i = 0; i < sources.length; i++) {
      var n = sources[i];
      try { n.onended = cleanup; } catch (e) {}
      try { n.stop(stopAt); } catch (e) {}
    }
  }

  function spawnLife(type, light, warmth) {
    safe(function () {
      var now = actx.currentTime;
      var pan = mkPanner(randRange(-0.5, 0.5));
      var g = actx.createGain(); g.gain.value = 0.0001;
      var out = pan ? [pan, mix] : [mix]; // appended after each branch's own gain — must not repeat it

      if (type === "chirp") {
        var o = actx.createOscillator(); o.type = "sine";
        var f = randRange(1400, 2600);
        o.frequency.setValueAtTime(f, now);
        o.frequency.exponentialRampToValueAtTime(f * randRange(1.15, 1.4), now + 0.045);
        o.frequency.exponentialRampToValueAtTime(f * 0.9, now + 0.14);
        var bp = actx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = f; bp.Q.value = 6;
        chain([o, bp, g].concat(out));
        var peak = 0.02 + light * 0.02;
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(peak, now + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
        o.start(now);
        endVoice([o], [o, bp, g].concat(pan ? [pan] : []), now + 0.2, pan);
      } else if (type === "drip") {
        var o2 = actx.createOscillator(); o2.type = "sine";
        var f2 = randRange(700, 1300);
        o2.frequency.setValueAtTime(f2, now);
        o2.frequency.exponentialRampToValueAtTime(f2 * 0.6, now + 0.3);
        chain([o2, g].concat(out));
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.03, now + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
        o2.start(now);
        endVoice([o2], [o2, g].concat(pan ? [pan] : []), now + 0.4, pan);
      } else if (type === "bird") {
        var o3 = actx.createOscillator(); o3.type = "sine";
        var f3 = randRange(1500, 2100);
        o3.frequency.setValueAtTime(f3, now);
        o3.frequency.exponentialRampToValueAtTime(f3 * 0.82, now + 0.22);
        var lp = actx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2600;
        chain([o3, lp, g].concat(out));
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.022 + warmth * 0.01, now + 0.05);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
        o3.start(now);
        endVoice([o3], [o3, lp, g].concat(pan ? [pan] : []), now + 0.55, pan);
      } else { // "creak" — low reed/log tone, the default hushed sound
        var o4 = actx.createOscillator(); o4.type = "triangle";
        var f4 = randRange(140, 220);
        o4.frequency.setValueAtTime(f4, now);
        o4.frequency.exponentialRampToValueAtTime(f4 * 0.75, now + 0.5);
        var lp2 = actx.createBiquadFilter(); lp2.type = "lowpass"; lp2.frequency.value = 500;
        chain([o4, lp2, g].concat(out));
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.018, now + 0.08);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
        o4.start(now);
        endVoice([o4], [o4, lp2, g].concat(pan ? [pan] : []), now + 0.65, pan);
      }
    });
  }

  // ---------- tickle: soft watery plip, randomized, warmth-scaled ----------
  function tickle(x, y, warmth) {
    if (!actx || !enabled || !ready) return;
    safe(function () {
      var now = actx.currentTime;
      var w = clamp01((warmth || 0) / 1.4);
      var octaveUp = w > 0.7 && Math.random() < 0.3;
      var freq = pick(PENTA) * (octaveUp ? 2 : 1) * randRange(0.985, 1.015);

      var panBase = 0;
      try {
        var vw = window.innerWidth || 0;
        if (vw > 0 && typeof x === "number") panBase = clamp01(x / vw) * 2 - 1;
      } catch (e) {}
      panBase *= 0.6;
      var pan = mkPanner(panBase);

      // tonal body — sine with a gentle downward glide, like a droplet settling
      var o = actx.createOscillator(); o.type = "sine";
      o.frequency.setValueAtTime(freq, now);
      o.frequency.exponentialRampToValueAtTime(freq * 0.82, now + 0.42);
      var og = actx.createGain(); og.gain.value = 0.0001;
      var outChain = pan ? [pan, mix] : [mix]; // appended after each branch's own gain — must not repeat it
      chain([o, og].concat(outChain));

      // soft noise transient beneath the tone — the "watery" edge, no click
      var ns = actx.createBufferSource(); ns.buffer = dropBuffer;
      var nsFilter = actx.createBiquadFilter(); nsFilter.type = "bandpass";
      nsFilter.frequency.value = freq * 1.6; nsFilter.Q.value = 2.2;
      var ng = actx.createGain(); ng.gain.value = 0.0001;
      chain([ns, nsFilter, ng].concat(outChain));

      var peak = 0.05 + w * 0.045;
      og.gain.setValueAtTime(0.0001, now);
      og.gain.exponentialRampToValueAtTime(peak, now + 0.018);
      og.gain.exponentialRampToValueAtTime(0.0001, now + 0.46);

      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.exponentialRampToValueAtTime(peak * 0.55, now + 0.008);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

      o.start(now);
      ns.start(now);

      var allNodes = [o, og, ns, nsFilter, ng].concat(pan ? [pan] : []);
      endVoice([o, ns], allNodes, now + 0.5, pan);
    });
  }

  TW.Audio = { init: init, setEnabled: setEnabled, update: update, tickle: tickle };
})(window.TW = window.TW || {});
