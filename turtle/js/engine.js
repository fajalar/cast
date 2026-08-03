/* engine.js — state, loop, input, daily gate, unlock, persistence.
 * Owns the source of truth; drives Render + Audio each frame.
 */
(function (TW) {
  var GATE_SECONDS = 30;          // play-seconds per calendar day
  var STEP = 0.055;               // progress added per tickle
  var HOLD_RATE = 0.22;           // progress/sec while holding
  var WARM_ATTACK = 0.9;          // warmth added per tickle (capped)
  var WARM_DECAY = 0.6;           // warmth decay per sec
  var LIGHT_NUDGE = 0.0018;       // permanent baseline light per tickle
  var LINE_HOLD = 3600;           // ms a line stays before it can be replaced

  var S = {
    canvas: null, story: null, render: null, audio: null, dom: null,
    ctx: null, dpr: 1, w: 0, h: 0,
    running: false, mode: "title", // title | play | gate | end
    sceneIndex: 0, progress: 0,
    warmth: 0, lightBaseline: 0, light: 0,
    touches: [], gait: 0,
    lastT: 0, secondsUsedToday: 0, lastActive: 0,
    free: false, reduceMotion: false,
    curLine: null, curLineAt: 0, shownLineKey: "",
    facing: 1
  };

  // ---------- persistence ----------
  function today() { var d = new Date(); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); }
  function load() {
    try {
      var raw = localStorage.getItem("tw:save");
      if (raw) {
        var o = JSON.parse(raw);
        S.sceneIndex = o.sceneIndex || 0;
        S.progress = o.sceneProgress || 0;
        S.lightBaseline = o.lightBaseline || 0;
        S.free = !!o.free;
        if (o.lastDate === today()) S.secondsUsedToday = o.secondsUsedToday || 0;
        else S.secondsUsedToday = 0;
      }
    } catch (e) {}
    // URL unlock
    try {
      var m = /[?&]free=([^&]+)/.exec(location.search);
      if (m && decodeURIComponent(m[1]) === S.story.meta.unlockCode) S.free = true;
    } catch (e) {}
  }
  function save() {
    try {
      localStorage.setItem("tw:save", JSON.stringify({
        lastDate: today(), secondsUsedToday: S.secondsUsedToday,
        sceneIndex: S.sceneIndex, sceneProgress: S.progress,
        lightBaseline: S.lightBaseline, free: S.free
      }));
    } catch (e) {}
  }

  // ---------- helpers ----------
  function scene() { return S.story.scenes[S.sceneIndex]; }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function resize() {
    S.dpr = Math.min(window.devicePixelRatio || 1, 2);
    S.w = window.innerWidth; S.h = window.innerHeight;
    S.canvas.width = S.w * S.dpr; S.canvas.height = S.h * S.dpr;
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

  // ---------- input ----------
  var holding = false;
  function tickle(x, y) {
    if (S.mode !== "play") return;
    S.touches.push({ x: x, y: y, age: 0 });
    if (S.touches.length > 12) S.touches.shift();
    S.warmth = clamp(S.warmth + WARM_ATTACK, 0, 1.4);
    S.progress += STEP;
    S.lightBaseline = clamp(S.lightBaseline + LIGHT_NUDGE, 0, 0.25);
    if (S.audio) S.audio.tickle(x, y, S.warmth);
  }
  function onDown(e) {
    var p = point(e); holding = true;
    if (S.mode === "play") tickle(p.x, p.y);
  }
  function onMove(e) { /* holding handled in loop for continuous warmth */ }
  function onUp() { holding = false; }
  function point(e) {
    var t = e.touches ? e.touches[0] : e;
    var r = S.canvas.getBoundingClientRect();
    return { x: (t.clientX - r.left), y: (t.clientY - r.top) };
  }

  // ---------- lines ----------
  function updateLine(t) {
    var sc = scene();
    var vis = S.story.linesUpTo(sc.id, S.progress);
    if (!vis.length) { setLine(null); return; }
    var last = vis[vis.length - 1];
    var key = sc.id + ":" + last.at;
    if (key !== S.shownLineKey) {
      // only replace after the current line has been up a beat
      if (S.curLine && (t - S.curLineAt) < LINE_HOLD) return;
      S.shownLineKey = key; S.curLine = last; S.curLineAt = t;
      setLine(last);
    }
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
    if (sc.title) { el.textContent = sc.title; el.style.opacity = 1; setTimeout(function () { el.style.opacity = 0; }, 3200); }
  }

  // ---------- scene flow ----------
  function advanceSceneIfDone() {
    var sc = scene();
    if (S.progress >= sc.traverse) {
      if (S.sceneIndex < S.story.scenes.length - 1) {
        S.sceneIndex++; S.progress = 0; S.curLine = null; S.shownLineKey = "";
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
  }
  function startPlay() {
    S.mode = "play"; showScreen(null);
    chapter(scene());
  }
  function gateOut() {
    S.mode = "gate"; save();
    S.dom.gatemsg.textContent = gateMessage();
    showScreen("gate");
  }
  function gateMessage() {
    var msgs = [
      "That is enough for today. Grief keeps the time it keeps. Come back tomorrow, and give him a little more.",
      "Rest. He'll wait on the log. He's good at waiting.",
      "A little each day. That's how a thing this heavy gets carried."
    ];
    return msgs[S.sceneIndex % msgs.length];
  }
  function endGame() {
    S.mode = "end"; S.progress = scene().traverse;
    // completed — clear daily limit relevance
    try { localStorage.setItem("tw:done", "1"); } catch (e) {}
    showScreen("end");
  }
  function restart() {
    S.sceneIndex = 0; S.progress = 0; S.lightBaseline = 0; S.curLine = null; S.shownLineKey = "";
    save(); startPlay();
  }

  function tryUnlock(val) {
    if ((val || "").trim().toLowerCase() === S.story.meta.unlockCode) {
      S.free = true; save();
      if (S.mode === "gate") startPlay();
      return true;
    }
    return false;
  }

  // ---------- loop ----------
  function frame(t) {
    if (!S.running) return;
    var dt = S.lastT ? (t - S.lastT) : 16; S.lastT = t;
    dt = Math.min(dt, 50);

    if (S.mode === "play") {
      // continuous warmth while holding
      if (holding) {
        S.progress += HOLD_RATE * dt / 1000;
        S.warmth = clamp(S.warmth + 1.2 * dt / 1000, 0, 1.4);
        S.lightBaseline = clamp(S.lightBaseline + LIGHT_NUDGE * 0.4, 0, 0.25);
      }
      // daily budget (active play only)
      if (!S.free) {
        S.secondsUsedToday += dt / 1000;
        if (S.secondsUsedToday >= GATE_SECONDS) { gateOut(); }
      }
      S.gait += (holding || S.warmth > 0.1 ? 0.12 : 0.02);
      advanceSceneIfDone();
      updateLine(t);
    }

    // warmth decay
    S.warmth = Math.max(0, S.warmth - WARM_DECAY * dt / 1000);
    // light eases scene baseline + player nudge
    var sc = scene();
    var target = clamp(sc.light + S.lightBaseline + S.warmth * 0.15, 0, 1);
    S.light += (target - S.light) * Math.min(1, dt / 400);

    // age touches
    for (var i = S.touches.length - 1; i >= 0; i--) {
      S.touches[i].age += dt;
      if (S.touches[i].age > 1000) S.touches.splice(i, 1);
    }

    var world = {
      t: t, dt: dt, scene: sc, env: sc.env, progress: clamp(S.progress / sc.traverse, 0, 1),
      light: S.light, warmth: clamp(S.warmth, 0, 1), touches: S.touches,
      turtle: { x: 0.4, y: 0.6, facing: S.facing, gait: S.gait },
      cast: castPositions(sc), fx: sc.fx || { rain: 0, mono: 0 },
      reduceMotion: S.reduceMotion
    };
    S.render.draw(world);
    if (S.audio) S.audio.update(world);

    requestAnimationFrame(frame);
  }

  // ---------- init ----------
  function init(cfg) {
    S.canvas = cfg.canvas; S.story = cfg.story; S.render = cfg.render; S.audio = cfg.audio; S.dom = cfg.dom;
    S.ctx = S.canvas.getContext("2d");
    S.reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    S.render.init(S.canvas);
    load();
    resize();
    window.addEventListener("resize", resize);

    // input
    S.canvas.addEventListener("pointerdown", onDown);
    S.canvas.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("keydown", function (e) {
      if (e.code === "Space" && S.mode === "play") { e.preventDefault(); tickle(S.w * 0.4, S.h * 0.55); }
    });

    // dom buttons
    S.dom.begin.addEventListener("click", function () {
      // if already finished today's budget and not free -> gate
      if (!S.free && S.secondsUsedToday >= GATE_SECONDS) { gateOut(); }
      else startPlay();
      if (S.audio) S.audio.init();
    });
    S.dom.again.addEventListener("click", restart);
    function wire(inp) {
      if (!inp) return;
      inp.addEventListener("keydown", function (e) {
        if (e.key === "Enter") { if (!tryUnlock(inp.value)) { inp.value = ""; inp.placeholder = "not quite"; } }
      });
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
    requestAnimationFrame(frame);
  }

  // Debug hooks for testing/inspection only (used by screenshot harness).
  function _jump(idOrIndex) {
    var idx = typeof idOrIndex === "number" ? idOrIndex : 0;
    if (typeof idOrIndex === "string") {
      for (var i = 0; i < S.story.scenes.length; i++) if (S.story.scenes[i].id === idOrIndex) { idx = i; break; }
    }
    S.free = true; S.sceneIndex = idx; S.progress = scene().traverse * 0.55;
    S.lightBaseline = 0; S.curLine = null; S.shownLineKey = "";
    if (S.mode !== "play") startPlay();
  }

  TW.Engine = { init: init, _jump: _jump, _state: S };
})(window.TW = window.TW || {});
