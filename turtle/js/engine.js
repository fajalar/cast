/* engine.js — state, loop, input, daily gate, unlock, persistence.
 * Owns the source of truth; drives Render + Audio each frame.
 *
 * Feel goals (see BIBLE.md):
 *  - every tickle is instantly rewarding but never maxes the world in one hit —
 *    warmth builds like coaxing, not a switch.
 *  - holding is patient and gentle; dragging ("stroking") is the richest input,
 *    laying a trail of ripples and building warmth faster than a still hold.
 *  - progress ONLY ever comes from the player's own warmth. Nothing auto-scrolls.
 *  - the daily gate arrives calmly, at a natural pause, never mid-gesture.
 */
(function (TW) {
  // ---------- tuning ----------
  var GATE_SECONDS = 30;              // active play-seconds per calendar day
  var GATE_GRACE_MS = 5000;           // max delay easing to the gate once due
  var MIN_READ_BEFORE_GATE = 500;     // ms the current line must have been up

  var WARM_CAP = 1.3;                 // internal warmth ceiling (display clamps to 1)
  var WARM_DECAY = 0.55;              // warmth lost per second

  var TAP_WARM = 0.55;                // warmth added per discrete tap
  var TAP_STEP_BASE = 0.045;          // progress per tap, at zero warmth
  var TAP_STEP_BONUS = 0.05;          // extra progress per tap at full warmth (coaxing ramp)

  var HOLD_WARM_TARGET = 1.15;        // warmth a stationary hold eases toward
  var HOLD_WARM_EASE_MS = 480;        // ease time-constant for that approach
  var HOLD_RATE_BASE = 0.085;         // progress/sec while holding, at zero warmth
  var HOLD_RATE_BONUS = 0.16;         // extra progress/sec at full warmth

  var STROKE_WARM_PER_PX = 0.0016;    // warmth per pixel dragged
  var STROKE_STEP_PER_PX = 0.00034;   // progress per pixel dragged
  var STROKE_MAX_SEG = 160;           // cap a single move segment (teleport guard)
  var STROKE_SEG_PX = 16;             // spacing between ripple points along a stroke
  var MAX_TOUCHES = 28;

  var LIGHT_CAP = 0.25;                    // ceiling for player-earned baseline light
  var LIGHT_NUDGE_TAP = 0.0018;            // baseline light per tap
  var LIGHT_NUDGE_HOLD_PER_SEC = 0.05;     // baseline light/sec while holding
  var LIGHT_NUDGE_STROKE_PER_PX = 0.0000045;

  var LINE_HOLD_MIN = 2200, LINE_HOLD_PER_CHAR = 55, LINE_HOLD_MAX = 6200;
  var AUTOSAVE_MS = 2500;             // throttle for mid-scene autosave while playing

  var S = {
    canvas: null, story: null, render: null, audio: null, dom: null,
    ctx: null, dpr: 1, w: 0, h: 0,
    running: false, mode: "title", // title | play | gate | end
    sceneIndex: 0, progress: 0,
    warmth: 0, lightBaseline: 0, light: 0,
    touches: [], gait: 0, seen: [],
    lastT: 0, secondsUsedToday: 0,
    pendingGate: false, gateFlagT: 0,
    free: false, reduceMotion: false,
    curLine: null, curLineAt: 0, curLineHoldMs: LINE_HOLD_MIN, shownLineKey: "",
    facing: 1, lastTurtleX: null, facingScene: -1, rafId: 0, lastVibeT: 0, lastAutosaveT: 0,
    lastPointer: { x: 0, y: 0 }, activePointerId: null
  };

  // ---------- small utils ----------
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function scene() { return S.story.scenes[S.sceneIndex]; }
  function warmthNorm() { return clamp(S.warmth, 0, 1); }
  function storageAvailable() {
    try { var k = "tw:__t"; localStorage.setItem(k, "1"); localStorage.removeItem(k); return true; }
    catch (e) { return false; }
  }
  var hasStorage = storageAvailable();

  function buzz(ms, minGapMs) {
    try {
      if (!navigator || typeof navigator.vibrate !== "function") return;
      var t = (window.performance && performance.now) ? performance.now() : Date.now();
      if (t - S.lastVibeT < (minGapMs || 50)) return;
      S.lastVibeT = t;
      navigator.vibrate(ms);
    } catch (e) {}
  }

  // ---------- persistence ----------
  function today() {
    var d = new Date();
    return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
  }
  function normalizePass(v) {
    return (v || "").toString().trim().toLowerCase().replace(/[\s"'`]/g, "");
  }
  function queryParam(name) {
    try {
      var m = new RegExp("[?&]" + name + "=([^&]*)").exec(location.search);
      return m ? decodeURIComponent(m[1].replace(/\+/g, " ")) : null;
    } catch (e) { return null; }
  }
  function load() {
    // ?reset=1 wipes any prior save before anything else reads it — for testing.
    var wantsReset = queryParam("reset") != null;
    if (wantsReset && hasStorage) {
      try { localStorage.removeItem("tw:save"); localStorage.removeItem("tw:done"); } catch (e) {}
    }
    if (!wantsReset && hasStorage) {
      try {
        var raw = localStorage.getItem("tw:save");
        if (raw) {
          var o = JSON.parse(raw);
          S.sceneIndex = o.sceneIndex || 0;
          S.progress = o.sceneProgress || 0;
          S.lightBaseline = o.lightBaseline || 0;
          S.free = !!o.free;
          S.seen = o.seen || [];
          S.secondsUsedToday = (o.lastDate === today()) ? (o.secondsUsedToday || 0) : 0;
        }
      } catch (e) {}
    }
    // URL unlock — checked after reset/load so `?reset=1&free=keepbasking` composes.
    var freeParam = queryParam("free");
    if (freeParam != null && normalizePass(freeParam) === normalizePass(S.story.meta.unlockCode)) {
      S.free = true;
    }
  }
  function save() {
    if (!hasStorage) return;
    try {
      localStorage.setItem("tw:save", JSON.stringify({
        lastDate: today(), secondsUsedToday: S.secondsUsedToday,
        sceneIndex: S.sceneIndex, sceneProgress: S.progress,
        lightBaseline: S.lightBaseline, free: S.free, seen: S.seen
      }));
    } catch (e) {}
  }
  function markSeen(id) {
    if (S.seen.indexOf(id) === -1) S.seen.push(id);
  }

  // ---------- layout ----------
  function resize() {
    S.dpr = Math.min(window.devicePixelRatio || 1, 2);
    S.w = window.innerWidth; S.h = window.innerHeight;
    S.canvas.width = Math.round(S.w * S.dpr); S.canvas.height = Math.round(S.h * S.dpr);
    S.canvas.style.width = S.w + "px"; S.canvas.style.height = S.h + "px";
    S.ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    S.render.resize(S.w, S.h, S.dpr);
  }

  function castPositions(sc) {
    if (!sc.cast) return [];
    return sc.cast.map(function (who, i) {
      return { who: who, x: 0.68 + i * 0.08, y: 6, state: "idle" };
    });
  }

  // ---------- input: the tickle ----------
  var holding = false;

  function pushTouch(x, y) {
    S.touches.push({ x: x, y: y, age: 0 });
    if (S.touches.length > MAX_TOUCHES) S.touches.splice(0, S.touches.length - MAX_TOUCHES);
  }

  // A discrete tap/click/keypress — instantly rewarding, never maxes the bloom
  // in one hit, so a couple more taps still feel like they're building something.
  function tickle(x, y) {
    if (S.mode !== "play") return;
    pushTouch(x, y);
    var bonus = TAP_STEP_BONUS * warmthNorm();
    S.warmth = clamp(S.warmth + TAP_WARM, 0, WARM_CAP);
    S.progress += TAP_STEP_BASE + bonus;
    S.lightBaseline = clamp(S.lightBaseline + LIGHT_NUDGE_TAP, 0, LIGHT_CAP);
    if (S.audio) S.audio.tickle(x, y, warmthNorm());
    buzz(9, 45);
  }

  // A drag/stroke segment — lays ripples along the path and rewards sustained
  // motion more than a static hold, the way petting an animal actually works.
  function addStroke(x0, y0, x1, y1) {
    if (S.mode !== "play") return;
    var dx = x1 - x0, dy = y1 - y0, dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < 1) return;
    var capped = Math.min(dist, STROKE_MAX_SEG);
    var steps = Math.max(1, Math.min(8, Math.round(dist / STROKE_SEG_PX)));
    for (var i = 1; i <= steps; i++) {
      var f = i / steps;
      pushTouch(x0 + dx * f, y0 + dy * f);
    }
    S.warmth = clamp(S.warmth + capped * STROKE_WARM_PER_PX, 0, WARM_CAP);
    S.progress += capped * STROKE_STEP_PER_PX;
    S.lightBaseline = clamp(S.lightBaseline + capped * LIGHT_NUDGE_STROKE_PER_PX, 0, LIGHT_CAP);
    if (S.audio && dist > STROKE_SEG_PX) S.audio.tickle(x1, y1, warmthNorm());
    buzz(6, 90);
  }

  function point(e) {
    var t = (e.touches && e.touches.length) ? e.touches[0] : e;
    var r = S.canvas.getBoundingClientRect();
    return { x: (t.clientX - r.left), y: (t.clientY - r.top) };
  }

  function onDown(e) {
    var p = point(e);
    holding = true;
    S.lastPointer = p;
    if (e.pointerId != null) {
      S.activePointerId = e.pointerId;
      try { S.canvas.setPointerCapture(e.pointerId); } catch (err) {}
    }
    if (S.mode === "play") tickle(p.x, p.y);
  }
  function onMove(e) {
    if (!holding || S.mode !== "play") { S.lastPointer = point(e); return; }
    var events = (e.getCoalescedEvents && e.getCoalescedEvents()) || [e];
    for (var i = 0; i < events.length; i++) {
      var p = point(events[i]);
      addStroke(S.lastPointer.x, S.lastPointer.y, p.x, p.y);
      S.lastPointer = p;
    }
  }
  function onUp(e) {
    holding = false;
    if (S.activePointerId != null) {
      try { S.canvas.releasePointerCapture(S.activePointerId); } catch (err) {}
      S.activePointerId = null;
    }
  }

  // ---------- lines ----------
  function lineHoldFor(line) {
    if (!line) return LINE_HOLD_MIN;
    var len = (line.text || "").length;
    return clamp(LINE_HOLD_MIN + len * LINE_HOLD_PER_CHAR, LINE_HOLD_MIN, LINE_HOLD_MAX);
  }
  function updateLine(t, progressFrac) {
    // Guard: if a scene completion flipped us out of play this frame (e.g. the
    // final scene ended the game), don't re-surface the caption over the overlay.
    if (S.mode !== "play") return;
    var sc = scene();
    var vis = S.story.linesUpTo(sc.id, progressFrac);
    if (!vis.length) { return; }
    var last = vis[vis.length - 1];
    var key = sc.id + ":" + last.at;
    if (key === S.shownLineKey) return;
    // Never replace a line before it's had a fair, length-scaled read.
    if (S.curLine && (t - S.curLineAt) < S.curLineHoldMs) return;
    S.shownLineKey = key; S.curLine = last; S.curLineAt = t; S.curLineHoldMs = lineHoldFor(last);
    setLine(last);
  }
  function setLine(line) {
    var el = S.dom.line;
    if (!line) { el.style.opacity = 0; return; }
    el.style.opacity = 0;
    setTimeout(function () {
      el.textContent = line.text;
      el.className = line.who && line.who !== "self" ? "who-" + line.who : "";
      el.style.opacity = 1;
    }, 220);
  }
  function chapter(sc) {
    var el = S.dom.chapter;
    if (sc.title) {
      el.textContent = sc.title; el.style.opacity = 1;
      setTimeout(function () { el.style.opacity = 0; }, 3200);
    }
  }

  // ---------- scene flow ----------
  function advanceSceneIfDone() {
    var sc = scene();
    if (S.progress >= sc.traverse) {
      if (S.sceneIndex < S.story.scenes.length - 1) {
        S.sceneIndex++; S.progress = 0; S.curLine = null; S.shownLineKey = "";
        markSeen(scene().id);
        setLine(null); chapter(scene());
        save();
      } else {
        endGame();
      }
    }
  }

  // ---------- modes ----------
  function showScreen(id) {
    ["title", "gate", "end"].forEach(function (k) {
      S.dom[k].classList.toggle("show", k === id);
    });
    // When any overlay (title/gate/end) is up, clear the in-world caption and
    // chapter label so overlay copy never collides with them.
    if (id) {
      if (S.dom.line) S.dom.line.style.opacity = 0;
      if (S.dom.chapter) S.dom.chapter.style.opacity = 0;
      S.curLine = null; S.shownLineKey = "";
    }
  }
  function startPlay() {
    S.mode = "play"; S.pendingGate = false; showScreen(null);
    markSeen(scene().id);
    chapter(scene());
  }
  function gateOut() {
    S.mode = "gate"; S.pendingGate = false; holding = false; save();
    S.dom.gatemsg.textContent = gateMessage();
    showScreen("gate");
  }
  function gateMessage() {
    var msgs = [
      "That is enough for today. Grief keeps the time it keeps. Come back tomorrow, and give him a little more.",
      "Rest now. He'll wait on the log. He's good at waiting.",
      "A little each day. That's how a thing this heavy gets carried.",
      "Enough warmth for today. Tomorrow there'll be more to give."
    ];
    return msgs[S.sceneIndex % msgs.length];
  }
  function endGame() {
    S.mode = "end"; S.progress = scene().traverse;
    markSeen(scene().id);
    if (hasStorage) { try { localStorage.setItem("tw:done", "1"); } catch (e) {} }
    save();
    showScreen("end");
  }
  function restart() {
    S.sceneIndex = 0; S.progress = 0; S.lightBaseline = 0; S.warmth = 0;
    S.curLine = null; S.shownLineKey = ""; S.touches = [];
    S.facing = 1; S.lastTurtleX = null; S.facingScene = -1;
    save(); startPlay();
  }

  function tryUnlock(val) {
    if (normalizePass(val) === normalizePass(S.story.meta.unlockCode)) {
      S.free = true; save();
      if (S.mode === "gate") startPlay();
      return true;
    }
    return false;
  }

  // ---------- loop ----------
  function frame(t) {
    if (!S.running) return;
    if (document.hidden) {
      // Don't burn cycles (or budget) while the tab is hidden. Resume cleanly.
      S.rafId = requestAnimationFrame(frame);
      return;
    }
    var dt = S.lastT ? (t - S.lastT) : 16; S.lastT = t;
    dt = Math.min(dt, 50);

    var sc = scene();
    var progressFrac = 0;

    if (S.mode === "play") {
      progressFrac = clamp(S.progress / sc.traverse, 0, 1);

      // continuous warmth while holding still (drag adds on top, via addStroke)
      if (holding) {
        S.warmth += (HOLD_WARM_TARGET - S.warmth) * Math.min(1, dt / HOLD_WARM_EASE_MS);
        S.warmth = clamp(S.warmth, 0, WARM_CAP);
        var rate = HOLD_RATE_BASE + HOLD_RATE_BONUS * warmthNorm();
        S.progress += rate * dt / 1000;
        S.lightBaseline = clamp(S.lightBaseline + LIGHT_NUDGE_HOLD_PER_SEC * dt / 1000, 0, LIGHT_CAP);
      }

      // daily budget — active play only, tab visible, not already free
      if (!S.free && !S.pendingGate) {
        S.secondsUsedToday += dt / 1000;
        if (S.secondsUsedToday >= GATE_SECONDS) {
          S.secondsUsedToday = GATE_SECONDS;
          S.pendingGate = true; S.gateFlagT = t;
        }
      }
      if (S.pendingGate) {
        var lineSettled = !S.curLine || (t - S.curLineAt) > MIN_READ_BEFORE_GATE;
        var overdue = (t - S.gateFlagT) > GATE_GRACE_MS;
        if ((!holding && lineSettled) || overdue) gateOut();
      }

      S.gait += (holding || S.warmth > 0.1 ? 0.12 : 0.03) * (dt / 16.67);
      advanceSceneIfDone();
      progressFrac = clamp(S.progress / scene().traverse, 0, 1);
      updateLine(t, progressFrac);

      // Mid-scene autosave — cheap and throttled, so a reload or tab-close
      // never loses more than a couple seconds of tickling. advanceSceneIfDone()
      // already saves at scene boundaries; this covers everything in between.
      if (!S.lastAutosaveT || t - S.lastAutosaveT >= AUTOSAVE_MS) {
        S.lastAutosaveT = t;
        save();
      }
    } else {
      progressFrac = clamp(S.progress / sc.traverse, 0, 1);
    }

    // warmth decay (always, so it settles calmly even on title/gate/end)
    S.warmth = Math.max(0, S.warmth - WARM_DECAY * dt / 1000);
    // light eases toward scene baseline + player-earned baseline + transient bloom
    sc = scene();
    var target = clamp(sc.light + S.lightBaseline + warmthNorm() * 0.15, 0, 1);
    S.light += (target - S.light) * Math.min(1, dt / 400);

    // age + drop touches
    for (var i = S.touches.length - 1; i >= 0; i--) {
      S.touches[i].age += dt;
      if (S.touches[i].age > 1000) S.touches.splice(i, 1);
    }

    // Face the way he's actually travelling. He advances left->right across a
    // scene (x grows with progress): moving right faces right, moving left faces
    // left. Convention: facing >= 0 draws him facing left, facing < 0 faces
    // right. Ignore the snap-back to the left edge when a new scene resets
    // progress (that's a cut, not a step), so he keeps facing his direction of
    // travel across scene boundaries. He starts facing left until he first moves.
    var turtleX = clamp(0.2 + 0.5 * progressFrac, 0, 1);
    if (S.lastTurtleX != null && S.facingScene === S.sceneIndex) {
      var dx = turtleX - S.lastTurtleX;
      if (dx > 0.0008) S.facing = -1;       // moving right -> face right
      else if (dx < -0.0008) S.facing = 1;  // moving left  -> face left
    }
    S.lastTurtleX = turtleX;
    S.facingScene = S.sceneIndex;

    var world = {
      t: t, dt: dt, scene: sc, env: sc.env, progress: progressFrac,
      light: S.light, warmth: clamp(S.warmth, 0, 1), touches: S.touches,
      turtle: { x: turtleX, y: 0.6, facing: S.facing, gait: S.gait },
      cast: castPositions(sc), fx: sc.fx || { rain: 0, mono: 0 },
      reduceMotion: S.reduceMotion
    };
    S.render.draw(world);
    if (S.audio) S.audio.update(world);

    S.rafId = requestAnimationFrame(frame);
  }

  // ---------- init ----------
  function init(cfg) {
    S.canvas = cfg.canvas; S.story = cfg.story; S.render = cfg.render; S.audio = cfg.audio; S.dom = cfg.dom;
    S.ctx = S.canvas.getContext("2d");

    var mql = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mql) {
      S.reduceMotion = !!mql.matches;
      try { mql.addEventListener("change", function (e) { S.reduceMotion = e.matches; }); }
      catch (e) { try { mql.addListener(function (e2) { S.reduceMotion = e2.matches; }); } catch (e3) {} }
    }

    S.render.init(S.canvas);
    load();
    resize();
    window.addEventListener("resize", resize);

    // input — pointer (covers mouse/touch/pen), keyboard fallback
    S.canvas.addEventListener("pointerdown", onDown);
    S.canvas.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    window.addEventListener("keydown", function (e) {
      if (e.code !== "Space" || S.mode !== "play") return;
      e.preventDefault();
      if (!e.repeat) {
        holding = true;
        var x = S.w * clamp(0.2 + 0.5 * clamp(S.progress / scene().traverse, 0, 1), 0, 1);
        var y = S.h * 0.58;
        S.lastPointer = { x: x, y: y };
        tickle(x, y);
      }
    });
    window.addEventListener("keyup", function (e) {
      if (e.code === "Space") holding = false;
    });

    // tab visibility — reset the clock so a big hidden gap never counts as a
    // frame, and save immediately on the way out so backgrounding/switching
    // apps never loses mid-scene progress (mobile sessions rarely end via
    // the calm gate — they end by the player just leaving).
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) { S.lastT = 0; }
      else { holding = false; save(); }
    });
    // pagehide fires on tab close / navigation / iOS Safari backgrounding —
    // the one lifecycle event that reliably fires even when visibilitychange
    // doesn't. Deliberately not relying on beforeunload alone (unreliable on
    // mobile Safari per the daily-gate contract).
    window.addEventListener("pagehide", function () { save(); });

    // dom buttons
    S.dom.begin.addEventListener("click", function () {
      if (!S.free && S.secondsUsedToday >= GATE_SECONDS) gateOut();
      else startPlay();
      if (S.audio) S.audio.init();
    });
    S.dom.again.addEventListener("click", restart);

    function wire(inp) {
      if (!inp) return;
      inp.addEventListener("keydown", function (e) {
        if (e.key !== "Enter") return;
        if (!tryUnlock(inp.value)) {
          inp.value = ""; inp.placeholder = "not quite";
          setTimeout(function () { inp.placeholder = "passphrase"; }, 1800);
        }
      });
      // Auto-unlock the instant the correct phrase is fully typed — no need
      // to hunt for Enter; easy for Matto, invisible for everyone else.
      inp.addEventListener("input", function () {
        if (normalizePass(inp.value) === normalizePass(S.story.meta.unlockCode)) tryUnlock(inp.value);
      });
      inp.addEventListener("focus", function () { inp.placeholder = "passphrase"; });
    }
    wire(S.dom.pass); wire(S.dom.pass2);

    // sound toggle
    var soundOn = false;
    S.dom.sound.addEventListener("click", function () {
      soundOn = !soundOn;
      if (S.audio) { S.audio.init(); S.audio.setEnabled(soundOn); }
      S.dom.sound.textContent = soundOn ? "sound on" : "sound off";
    });

    // start
    showScreen("title");
    S.mode = "title";
    S.running = true;
    S.rafId = requestAnimationFrame(frame);
  }

  // Debug hooks for testing/inspection only (used by screenshot harness).
  function _jump(idOrIndex) {
    var idx = typeof idOrIndex === "number" ? idOrIndex : 0;
    if (typeof idOrIndex === "string") {
      for (var i = 0; i < S.story.scenes.length; i++) if (S.story.scenes[i].id === idOrIndex) { idx = i; break; }
    }
    S.free = true; S.sceneIndex = idx; S.progress = scene().traverse * 0.55;
    S.lightBaseline = 0; S.warmth = 0; S.curLine = null; S.shownLineKey = "";
    S.pendingGate = false; holding = false; S.touches = [];
    if (S.mode !== "play") startPlay();
  }

  TW.Engine = { init: init, _jump: _jump, _state: S };
})(window.TW = window.TW || {});
