/* render.js — all canvas drawing for "The Warmth He Kept"
 * Minimalist vector, Florence-like. Pure function of the read-only `world`.
 * Owns no game state; only drawing caches (precomputed jitter tables, gradients
 * scratch objects reused across frames to avoid hot-path allocation).
 */
(function (TW) {
  "use strict";

  // ---------- palette (BIBLE tokens, exact) ----------
  var COLD  = [74, 107, 122];   // guilt / grief water-blue
  var GOLD  = [233, 184, 99];   // forgiveness sun
  var MIRE  = [11, 18, 16];     // deepest bog
  var SILT  = [22, 34, 27];     // murky mid-ground
  var REED  = [60, 82, 63];     // sedge green
  var REEDL = [94, 122, 90];    // reeds catching light
  var SLATE = [138, 160, 166];  // cold pale sky
  var PALE  = [232, 228, 213];  // bone / reed-light
  var AMBER = [198, 133, 63];   // first warmth
  var WARM  = [255, 232, 176];  // the touch-bloom
  var BLOOD = [178, 74, 56];    // marginal scutes, sparingly

  // ---------- tiny math ----------
  function lerp(a, b, t) { return a + (b - a) * t; }
  function mix(c1, c2, t) { return [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)]; }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function hash(n) { var x = Math.sin(n) * 43758.5453123; return x - Math.floor(x); }

  // rgb() builds a string each call — unavoidable with canvas fillStyle, but
  // we keep a 1-entry memo since consecutive calls in a loop are often unique
  // anyway; the real allocation-avoidance is not rebuilding color *arrays*
  // per frame (see cached palettes below).
  function rgb(c, a) {
    return "rgba(" + (c[0] | 0) + "," + (c[1] | 0) + "," + (c[2] | 0) + "," + (a == null ? 1 : a) + ")";
  }
  function desat(c, m) {
    if (m <= 0.001) return c;
    var l = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
    return [lerp(c[0], l, m), lerp(c[1], l, m), lerp(c[2], l, m)];
  }

  var ctx, W = 0, H = 0, DPR = 1, cv;
  // offscreen buffer used only for the pool mirror's soft feather mask (Fix #1):
  // allocated once here / resized on resize(), never per-frame.
  var rbuf, rbctx;

  function init(canvas) {
    cv = canvas; ctx = canvas.getContext("2d");
    rbuf = document.createElement("canvas");
    rbctx = rbuf.getContext("2d");
  }
  function resize(w, h, dpr) {
    W = w; H = h; DPR = dpr;
    if (rbctx) {
      rbuf.width = Math.max(1, Math.round(w * dpr));
      rbuf.height = Math.max(1, Math.round(h * dpr));
      rbctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  function lightColor(v) { return rgb(mix(COLD, GOLD, clamp(v, 0, 1))); }

  // ---------- precomputed jitter tables (built once, reused every frame) ----------
  var RN = 72;
  var RH = [];
  (function () {
    for (var i = 0; i < RN; i++) {
      RH.push({
        u: hash(i * 12.9898 + 1.7),   // x fraction along a band
        v: hash(i * 3.271 + 5.2),     // height fraction
        w: hash(i * 7.11 + 2.3),      // 0..1 "closeness" (depth) within band
        p: hash(i * 5.03 + 9.7) * 6.283 // sway phase
      });
    }
  })();
  var RAIN_N = 160;
  var RAINT = [];
  (function () {
    for (var i = 0; i < RAIN_N; i++) RAINT.push({ x: hash(i * 9.7 + 2.1), y: hash(i * 4.3 + 6.6), s: 0.6 + hash(i * 2.9 + 1.1) * 0.8 });
  })();

  // ================= backdrop =================

  function skyGrad(light, mono, env) {
    var top, hor;
    if (env === "storm") {
      top = desat(mix([18, 22, 26], [40, 40, 42], light), mono);
      hor = desat(mix([46, 58, 62], [90, 84, 70], light), mono * 0.9);
    } else if (env === "log") {
      top = mix([30, 34, 46], [64, 46, 44], light);
      hor = mix(COLD, [244, 200, 120], light);
    } else {
      top = desat(mix([22, 30, 38], [56, 46, 42], light), mono);
      hor = desat(mix(COLD, GOLD, light), mono);
    }
    var g = ctx.createLinearGradient(0, 0, 0, H * 0.62);
    g.addColorStop(0, rgb(top));
    g.addColorStop(0.7, rgb(mix(hor, top, 0.35)));
    g.addColorStop(1, rgb(mix(hor, MIRE, 0.18)));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H * 0.62);
  }

  // low, soft cloud washes — kept only where the scene calls for weather
  // (storm, log); the calmer scenes stay clear, generous, empty sky.
  function clouds(light, mono, env, t, K) {
    if (env !== "storm" && env !== "log") return;
    var n = env === "storm" ? 4 : 2;
    var baseCol = env === "storm" ? [26, 28, 32] : mix([255, 214, 160], GOLD, 0.4);
    baseCol = desat(baseCol, mono);
    for (var i = 0; i < n; i++) {
      var r = RH[i];
      var cx = W * (0.1 + r.u * 0.8) + (K ? Math.sin(t / 9000 + i) * 8 : 0);
      var cy = H * (0.06 + r.v * 0.2);
      var cw = W * (0.3 + r.w * 0.22);
      var ch = cw * (env === "storm" ? 0.2 : 0.11);
      var a = env === "storm" ? 0.20 + r.w * 0.12 : 0.09 + r.w * 0.06;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ch / cw);
      var g = ctx.createRadialGradient(0, 0, 0, 0, 0, cw);
      g.addColorStop(0, rgb(baseCol, a));
      g.addColorStop(0.45, rgb(baseCol, a * 0.4));
      g.addColorStop(1, rgb(baseCol, 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, cw, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  function horizonHaze(horizon, light, mono, env) {
    var col = env === "log" ? mix(GOLD, [255, 220, 170], 0.5) : mix(COLD, PALE, 0.25 + light * 0.3);
    col = desat(col, mono * 0.7);
    var g = ctx.createLinearGradient(0, horizon - H * 0.09, 0, horizon + H * 0.02);
    g.addColorStop(0, rgb(col, 0));
    g.addColorStop(1, rgb(col, env === "storm" ? 0.10 : 0.22));
    ctx.fillStyle = g;
    ctx.fillRect(0, horizon - H * 0.09, W, H * 0.11);
  }

  function waterGrad(t, light, mono, horizon, env, K) {
    var deep = desat(mix([14, 22, 26], mix(COLD, GOLD, light * 0.85), 0.45), mono);
    var g = ctx.createLinearGradient(0, horizon, 0, H);
    if (env === "pool") {
      // mirror: closely echoes the sky, glassy, minimal darkening with depth
      g.addColorStop(0, rgb(mix(deep, GOLD, light * 0.3), 1));
      g.addColorStop(0.5, rgb(mix(deep, MIRE, 0.18)));
      g.addColorStop(1, rgb(mix(MIRE, deep, 0.4)));
    } else if (env === "log") {
      g.addColorStop(0, rgb(mix(deep, [255, 210, 140], 0.55)));
      g.addColorStop(0.45, rgb(mix(deep, GOLD, 0.22)));
      g.addColorStop(1, rgb(MIRE));
    } else {
      g.addColorStop(0, rgb(mix(deep, GOLD, light * 0.22)));
      g.addColorStop(1, rgb(MIRE));
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, horizon, W, H - horizon);

    if (env === "storm") { turbulence(t, mono, horizon, K); return; }
    if (env === "pool") { mirrorCalm(t, mono, light, horizon, K); return; }
    if (env === "stream") { streamCurrent(t, mono, light, horizon, K); return; }

    var shimmer = desat(mix([120, 150, 150], GOLD, light), mono);
    var lines = 6;
    ctx.save();
    for (var i = 0; i < lines; i++) {
      var y = horizon + (H - horizon) * (0.06 + i * 0.14);
      var a = (0.05 + 0.05 * Math.sin(t / 900 + i)) * (env === "log" ? 1.4 : 1);
      ctx.strokeStyle = rgb(shimmer, clamp(a, 0, 0.22));
      ctx.lineWidth = Math.max(1, DPR);
      ctx.beginPath();
      var drift = t / 700;
      for (var x = 0; x <= W; x += 14) {
        var yy = y + (K ? Math.sin(x / 60 + drift + i) * (2 + i * 0.5) : 0);
        if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // pool: dead-still water, at most one faint break-line — the calm centerpiece
  function mirrorCalm(t, mono, light, horizon, K) {
    var col = desat(mix(SLATE, GOLD, light), mono);
    ctx.strokeStyle = rgb(col, 0.06);
    ctx.lineWidth = 1;
    ctx.beginPath();
    var y = horizon + (H - horizon) * 0.5;
    for (var x = 0; x <= W; x += 20) {
      var yy = y + (K ? Math.sin(x / 220 + t / 3400) * 1.2 : 0);
      if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }

  // stream: a real crossing — a shaded current-channel band plus dashed
  // current lines that push continuously in one horizontal direction (using
  // world.t for motion), nearer rows faster/longer than far ones so it reads
  // as flowing water, not the still glass of the pool or the flat bog water.
  // reduceMotion calms the push to a slow drift rather than stopping it dead.
  function streamCurrent(t, mono, light, horizon, K) {
    var col = desat(mix([168, 194, 194], GOLD, light * 0.3), mono);
    // the current-channel: a visibly deeper, faster-looking mid-band
    var chan = ctx.createLinearGradient(0, horizon, 0, H);
    chan.addColorStop(0, rgb(mix(COLD, MIRE, 0.32), 0.14));
    chan.addColorStop(0.4, rgb(mix(SLATE, COLD, 0.55), 0.16));
    chan.addColorStop(0.72, rgb(mix(COLD, MIRE, 0.18), 0.17));
    chan.addColorStop(1, rgb(mix(COLD, MIRE, 0.36), 0.09));
    ctx.fillStyle = chan;
    ctx.fillRect(0, horizon, W, H - horizon);

    var rows = 8;
    var speed = K ? 1 : 0.15;
    ctx.save();
    ctx.lineCap = "round";
    for (var i = 0; i < rows; i++) {
      var f = i / (rows - 1); // 0 near horizon .. 1 near viewer
      var y = horizon + (H - horizon) * (0.08 + f * 0.86);
      var len = lerp(22, 60, f);
      var gap = len * (1.3 + (i % 2) * 0.3);
      var period = len + gap;
      var vspeed = lerp(55, 170, f) * speed; // nearer water pushes faster
      var phase = (t / 1000) * vspeed;
      var startX = ((i * 43 + phase) % period) - period;
      var baseA = 0.14 + f * 0.22;
      ctx.lineWidth = lerp(1.1, 2.6, f);
      for (var x = startX; x < W + period; x += period) {
        var yy = y + (K ? Math.sin(x / 150 + t / 1500 + i) * 1.6 : 0);
        // dim tail -> bright leading edge: a short motion-trail that reads
        // unmistakably as a push in one horizontal direction, even in a
        // single still frame.
        ctx.strokeStyle = rgb(col, baseA * 0.35);
        ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + len * 0.55, yy + 0.9); ctx.stroke();
        ctx.strokeStyle = rgb(col, baseA);
        ctx.beginPath(); ctx.moveTo(x + len * 0.5, yy + 0.8); ctx.lineTo(x + len, yy + 1.6); ctx.stroke();
      }
    }
    ctx.restore();
  }

  // storm: choppy, jagged, restless — not smooth sine, real turbulence
  function turbulence(t, mono, horizon, K) {
    var col = desat(mix([70, 82, 90], SLATE, 0.4), mono);
    ctx.save();
    for (var i = 0; i < 10; i++) {
      var y = horizon + (H - horizon) * (0.05 + i * 0.09);
      ctx.strokeStyle = rgb(col, 0.10 + (i % 3) * 0.03);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      var seedT = K ? t / 220 : 0;
      for (var x = 0; x <= W; x += 9) {
        var jag = Math.sin(x * 0.14 + i * 2.1 + seedT) * 3 + Math.sin(x * 0.4 + i + seedT * 1.7) * 1.6;
        var yy = y + jag;
        if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // sun disc + glow. Only meaningfully visible once light climbs.
  function sunGlow(light, mono, horizon, env) {
    if (light < 0.18 && env !== "log") return;
    var sx = env === "log" ? W * 0.62 : W * 0.74;
    var sy = horizon - H * (env === "log" ? 0.05 : 0.02);
    var r = (env === "log" ? 70 : 34) + light * (env === "log" ? 210 : 120);
    var core = env === "log" ? [255, 224, 168] : GOLD;
    var g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    g.addColorStop(0, rgb(desat(core, mono * 0.4), 0.55 * light + (env === "log" ? 0.25 : 0)));
    g.addColorStop(0.4, rgb(desat(GOLD, mono * 0.5), 0.22 * light));
    g.addColorStop(1, rgb(GOLD, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
    if (env === "log") {
      // the disc itself, low and warm
      ctx.fillStyle = rgb(mix([255, 236, 200], GOLD, 0.3), 0.85);
      ctx.beginPath(); ctx.ellipse(sx, sy, r * 0.24, r * 0.22, 0, 0, Math.PI * 2); ctx.fill();
      sunGlitterPath(sx, horizon, mono);
    }
  }

  // the warm glitter road on the water beneath a low gold sun
  function sunGlitterPath(sx, horizon, mono) {
    ctx.save();
    var top = W * 0.10, bot = W * 0.62;
    for (var i = 0; i < 26; i++) {
      var r = RH[(i + 20) % RN];
      var f = r.v; // 0 near horizon .. 1 near viewer
      var y = horizon + (H - horizon) * f;
      var spread = lerp(top, bot, f) * 0.5;
      var x = sx + (r.u - 0.5) * 2 * spread;
      var len = lerp(6, 30, f) * (0.5 + r.w);
      var a = (0.10 + r.w * 0.22) * (1 - f * 0.3);
      ctx.strokeStyle = rgb(desat([255, 224, 160], mono * 0.4), a);
      ctx.lineWidth = lerp(1, 2.6, f);
      ctx.beginPath(); ctx.moveTo(x - len / 2, y); ctx.lineTo(x + len / 2, y); ctx.stroke();
    }
    ctx.restore();
  }

  // ================= reeds (parallax, grounded) =================
  // Draws a band of reeds rooted exactly on `baseY` (no floating). `depth`
  // per-blade (RH[i].w) drives color/width/alpha so far ones recede.
  function reedBand(i0, i1, x0, x1, baseY, hMin, hMax, colFar, colNear, lw0, lw1, a0, a1, swayAmp, t, K, gap, bend) {
    for (var i = i0; i < i1; i++) {
      var r = RH[i % RN];
      var x = x0 + r.u * (x1 - x0);
      if (gap) {
        var d = Math.abs(x - gap.cx) / (gap.w * 0.5);
        if (d < 0.6) continue;
        if (d < 1 && r.w < 0.5) continue;
      }
      var depth = r.w;
      var h = hMin + r.v * (hMax - hMin);
      var col = mix(colFar, colNear, depth);
      var lw = lerp(lw0, lw1, depth);
      var a = lerp(a0, a1, depth);
      var sway = K ? Math.sin(t / 1300 + r.p) * swayAmp * (0.55 + 0.45 * depth) : swayAmp * 0.12 * (r.p > Math.PI ? 1 : -1);
      var lean = bend || 0;
      var by = baseY - (1 - depth) * 1.5; // far blades sit a hair higher = embedded in haze
      ctx.strokeStyle = rgb(col, a);
      ctx.lineWidth = lw;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x, by);
      ctx.quadraticCurveTo(x + (sway + lean) * 0.55, by - h * 0.55, x + sway + lean * 1.6, by - h);
      ctx.stroke();
      // tiny root shadow so the blade reads as planted, not pasted
      if (depth > 0.5) {
        ctx.fillStyle = rgb(mix(col, MIRE, 0.6), a * 0.5);
        ctx.beginPath(); ctx.ellipse(x, by + 1, lw * 1.4, lw * 0.6, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  // ================= grounded set pieces =================

  // The old log — a half-submerged cylinder (flush waterline, domed top),
  // not a flat lens. Returns a function to place things on its surface.
  function drawLog(x0, x1, waterY, light, mono, K, t) {
    var len = x1 - x0;
    var domeH = Math.max(14, len * 0.09);
    var top = mix([58, 46, 36], [96, 70, 44], light);
    var top2 = mix([40, 32, 26], [70, 50, 32], light);
    top = desat(top, mono); top2 = desat(top2, mono);

    // soft contact shadow on the water first (grounding)
    var shg = ctx.createRadialGradient((x0 + x1) / 2, waterY + 3, 2, (x0 + x1) / 2, waterY + 3, len * 0.6);
    shg.addColorStop(0, rgb(MIRE, 0.45));
    shg.addColorStop(1, rgb(MIRE, 0));
    ctx.fillStyle = shg;
    ctx.beginPath(); ctx.ellipse((x0 + x1) / 2, waterY + 4, len * 0.56, domeH * 0.9, 0, 0, Math.PI * 2); ctx.fill();

    ctx.beginPath();
    ctx.moveTo(x0, waterY);
    ctx.quadraticCurveTo(x0 + len * 0.10, waterY - domeH * 0.92, x0 + len * 0.5, waterY - domeH);
    ctx.quadraticCurveTo(x0 + len * 0.90, waterY - domeH * 0.92, x1, waterY);
    ctx.lineTo(x1 - len * 0.025, waterY + 2);
    ctx.lineTo(x0 + len * 0.025, waterY + 2);
    ctx.closePath();
    var lg = ctx.createLinearGradient(0, waterY - domeH, 0, waterY + 2);
    lg.addColorStop(0, rgb(top));
    lg.addColorStop(1, rgb(mix(top2, MIRE, 0.35)));
    ctx.fillStyle = lg;
    ctx.fill();

    // bark texture — a few strokes parallel to the dome
    ctx.strokeStyle = rgb(mix(top2, MIRE, 0.2), 0.5);
    ctx.lineWidth = 1.4;
    for (var b = 0; b < 4; b++) {
      var f0 = 0.14 + b * 0.045;
      ctx.beginPath();
      ctx.moveTo(x0 + len * (0.12 + b * 0.02), waterY - domeH * (0.35 + f0));
      ctx.quadraticCurveTo(x0 + len * 0.5, waterY - domeH * (0.92 + f0 * 0.3), x1 - len * (0.12 + b * 0.02), waterY - domeH * (0.35 + f0));
      ctx.stroke();
    }
    // rounded end caps
    ctx.fillStyle = rgb(mix(top2, MIRE, 0.3), 0.8);
    ctx.beginPath(); ctx.ellipse(x0 + len * 0.02, waterY, 5, domeH * 0.16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x1 - len * 0.02, waterY, 5, domeH * 0.16, 0, 0, Math.PI * 2); ctx.fill();
    // top highlight ridge, brighter with warmth
    ctx.strokeStyle = rgb(mix(GOLD, PALE, 0.3), 0.12 + light * 0.28);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x0 + len * 0.16, waterY - domeH * 0.7);
    ctx.quadraticCurveTo(x0 + len * 0.5, waterY - domeH * 1.02, x1 - len * 0.16, waterY - domeH * 0.7);
    ctx.stroke();

    // gentle rings where the log meets the water
    if (K) {
      ctx.strokeStyle = rgb(mix(COLD, GOLD, light), 0.10);
      ctx.lineWidth = 1;
      var ripple = (t / 2600) % 1;
      ctx.beginPath(); ctx.ellipse(x0 + 4, waterY + 2, 8 + ripple * 10, 2 + ripple * 2, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(x1 - 4, waterY + 2, 8 + ripple * 10, 2 + ripple * 2, 0, 0, Math.PI * 2); ctx.stroke();
    }

    return function surfaceY(f) { // f: 0..1 fraction along the log
      return waterY - domeH * Math.sin(clamp(f, 0.04, 0.96) * Math.PI);
    };
  }

  // a mud/reed bank path the turtle walks — implies ground as a soft trodden
  // trail (stacked soft blobs, no hard converging edges — never a light beam).
  function drawPath(horizon, progress, mono, light) {
    var mud = desat(mix([16, 14, 11], [28, 22, 15], light * 0.4), mono);
    var cx = W * (0.28 + 0.44 * progress);
    ctx.save();
    var n = 15;
    for (var i = 0; i < n; i++) {
      var f = i / (n - 1);
      var y = horizon - 2 + f * (H - horizon + 30);
      var rx = lerp(3, W * 0.22, Math.pow(f, 0.9));
      var ry = rx * 0.22 + 5;
      var a = 0.15 * (0.35 + 0.65 * f);
      var g = ctx.createRadialGradient(cx, y, 0, cx, y, rx);
      g.addColorStop(0, rgb(mud, a));
      g.addColorStop(1, rgb(mud, 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(cx, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    return cx;
  }

  // half-submerged crossing stones for the stream
  function drawStones(xs, waterY, mono, light) {
    var top = desat(mix([70, 72, 68], [110, 96, 74], light * 0.5), mono);
    for (var i = 0; i < xs.length; i++) {
      var x = xs[i];
      var r = 12 + (i % 2) * 3;
      ctx.fillStyle = rgb(MIRE, 0.35);
      ctx.beginPath(); ctx.ellipse(x, waterY + 3, r * 1.3, r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = rgb(top);
      ctx.beginPath(); ctx.ellipse(x, waterY - r * 0.28, r, r * 0.62, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = rgb(mix(GOLD, PALE, 0.4), 0.10 + light * 0.2);
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(x, waterY - r * 0.28, r * 0.7, Math.PI, Math.PI * 1.75); ctx.stroke();
    }
  }

  // ================= the painted turtle =================
  // Local frame: +x is forward (the direction of travel / gaze). Draw order
  // matters for a readable silhouette: shell first, then legs overlapping
  // its rim (so they are visible, not painted over), then head last.
  function turtleCore(sc, mono, light, gait, breathe, blink, legLift) {
    var shellTop = desat(mix([34, 40, 33], [52, 44, 32], light), mono);
    var shellDeep = desat(mix([15, 19, 16], [26, 22, 17], light), mono);
    var scuteLine = desat(mix([58, 68, 55], mix(GOLD, [96, 100, 78], 0.5), light), mono);
    var skin = desat(mix([70, 82, 60], [158, 138, 76], light * 0.55), mono);
    var skinDeep = desat(mix([46, 56, 40], [104, 88, 50], light * 0.5), mono);
    var stripe = desat(mix([158, 156, 92], [230, 204, 100], light * 0.6 + 0.3), mono);

    ctx.save();
    ctx.scale(1, breathe);

    // --- domed carapace, flush at the base (not a lens) ---
    ctx.beginPath();
    ctx.moveTo(-35, 17);
    ctx.bezierCurveTo(-41, -7, -28, -23, 1, -24);
    ctx.bezierCurveTo(31, -23, 42, -8, 36, 16);
    ctx.quadraticCurveTo(2, 24, -35, 17);
    ctx.closePath();
    var domeG = ctx.createLinearGradient(-10, -24, 6, 18);
    domeG.addColorStop(0, rgb(shellTop));
    domeG.addColorStop(1, rgb(shellDeep));
    ctx.fillStyle = domeG;
    ctx.fill();

    // vertebral + pleural scute seams — hand-felt, asymmetric, not a grid
    ctx.strokeStyle = rgb(scuteLine, 0.55);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(2, -23); ctx.quadraticCurveTo(6, -3, 1, 17);
    ctx.stroke();
    var seams = [
      [-13, -20, -22, -6, -27, 11],
      [-2, -21, 6, -8, 4, 12],
      [12, -19, 20, -4, 22, 13],
      [26, -12, 33, 1, 30, 14]
    ];
    for (var s = 0; s < seams.length; s++) {
      var q = seams[s];
      ctx.beginPath();
      ctx.moveTo(q[0] * 0.3, -20);
      ctx.bezierCurveTo(q[0], q[1], q[2], q[3], q[4], q[5]);
      ctx.stroke();
    }
    // rim seam — where the marginal band begins
    ctx.strokeStyle = rgb(shellDeep, 0.65); ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-34, 12); ctx.quadraticCurveTo(1, 20, 35, 11);
    ctx.stroke();
    // marginal scutes — red-orange, sparingly, riding the rear rim only
    ctx.fillStyle = rgb(desat(BLOOD, mono), 0.62);
    for (var m = 0; m <= 4; m++) {
      var mx = 4 + m * 7.4;
      var my = 13 + Math.sin(m * 0.9) * 1.4 + m * 0.6;
      ctx.beginPath();
      ctx.ellipse(mx, my, 3.4, 2, 0.25, 0, Math.PI * 2);
      ctx.fill();
    }

    // far-side (hinted) legs — a sliver of depth behind the near legs
    ctx.fillStyle = rgb(mix(skinDeep, MIRE, 0.3));
    ctx.beginPath(); ctx.ellipse(19, 6 - legLift.back * 0.3, 5, 6, -0.1, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-18, 6 - legLift.front * 0.3, 5.5, 6.4, 0.1, 0, Math.PI * 2); ctx.fill();

    // tail, tucked at the rear rim
    ctx.fillStyle = rgb(skinDeep);
    ctx.beginPath(); ctx.moveTo(31, 10); ctx.quadraticCurveTo(38, 13, 34, 18); ctx.quadraticCurveTo(29, 15, 31, 10); ctx.fill();

    // near back leg — stubby, planted low, toes visible at the rim (grounded)
    ctx.save(); ctx.translate(22, 8 - legLift.back); ctx.rotate(-0.28 + legLift.back * 0.03);
    ctx.fillStyle = rgb(skin);
    ctx.beginPath(); ctx.ellipse(0, 0, 7.2, 5.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = rgb(skinDeep); ctx.lineWidth = 1.2; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(4, 3.4); ctx.lineTo(6.4, 6.6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0.5, 4.6); ctx.lineTo(1, 8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-3, 4.4); ctx.lineTo(-4.4, 7.6); ctx.stroke();
    ctx.restore();

    // near front leg — reaches slightly forward, low and grounded
    ctx.save(); ctx.translate(-22, 8 - legLift.front); ctx.rotate(0.30 - legLift.front * 0.03);
    ctx.fillStyle = rgb(skin);
    ctx.beginPath(); ctx.ellipse(0, 0, 7.6, 5.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = rgb(skinDeep); ctx.lineWidth = 1.2; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(-4, 3.4); ctx.lineTo(-6.6, 6.8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-0.4, 4.8); ctx.lineTo(-0.6, 8.2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(3.2, 4.2); ctx.lineTo(5, 7.4); ctx.stroke();
    ctx.restore();

    // --- head & neck, forward = +x ---
    ctx.fillStyle = rgb(skin);
    ctx.beginPath();
    ctx.ellipse(-32, 0, 8, 6.5, 0.08, 0, Math.PI * 2); ctx.fill(); // neck stub
    var headDip = sc.headDip;
    ctx.save(); ctx.translate(-45, -1 + headDip);
    ctx.rotate(0.06 + headDip * 0.012);
    ctx.beginPath(); ctx.ellipse(0, 0, 12, 8.2, 0, 0, Math.PI * 2); ctx.fill();
    // yellow stripes on head/neck
    ctx.strokeStyle = rgb(stripe, 0.92); ctx.lineWidth = 1.4; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(7, -4.4); ctx.quadraticCurveTo(-4, -5.6, -10, -2.4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(8, 1); ctx.quadraticCurveTo(-3, 1.6, -10, 2.8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(7, 5.6); ctx.quadraticCurveTo(-2, 7, -8, 6.4); ctx.stroke();
    // eye + blink
    if (blink) { ctx.strokeStyle = rgb(skinDeep); ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(-8, -1.5); ctx.lineTo(-2.5, -1.5); ctx.stroke(); }
    else {
      ctx.fillStyle = rgb([14, 15, 12]);
      ctx.beginPath(); ctx.arc(-5.5, -1.5, 1.7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = rgb(PALE, 0.5);
      ctx.beginPath(); ctx.arc(-5, -2, 0.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    ctx.restore(); // breathe scale
  }

  var TURTLE_SCALE = 1.85; // visual size boost — he is the emotional anchor, must read clearly
  var TURTLE_FOOT = 17;    // local-unit distance from body origin down to the ground contact

  function turtle(px, py, scaleIn, facing, light, warmth, mono, gait, t, K, reduceMotion) {
    var scale = scaleIn * TURTLE_SCALE;
    ctx.save();
    ctx.translate(px, py - TURTLE_FOOT * scale);

    // contact shadow, grounds him on whatever surface he's on
    ctx.fillStyle = rgb(MIRE, 0.32);
    ctx.beginPath(); ctx.ellipse(0, TURTLE_FOOT * scale + 2, 33 * scale, 7 * scale, 0, 0, Math.PI * 2); ctx.fill();

    // warmth bloom — soft, layered, never garish
    if (warmth > 0.008) {
      var r = (100 + warmth * 120) * scale;
      var g = ctx.createRadialGradient(0, -4 * scale, 0, 0, -4 * scale, r);
      g.addColorStop(0, rgb(WARM, 0.15 * warmth));
      g.addColorStop(0.45, rgb(mix(WARM, GOLD, 0.4), 0.075 * warmth));
      g.addColorStop(1, rgb(WARM, 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, -4 * scale, r, 0, Math.PI * 2); ctx.fill();
    }

    ctx.scale(facing < 0 ? -scale : scale, scale);

    var gaitOn = clamp(Math.abs(Math.sin(gait * 0.5)) + Math.abs(gait % 6.283 > 0.001 ? 1 : 0) * 0, 0, 1);
    var moving = (gait % 6.2832) !== 0;
    var frontSwing = Math.sin(gait);
    var backSwing = Math.sin(gait + Math.PI);
    var legLift = { front: Math.max(0, frontSwing) * 2.4, back: Math.max(0, backSwing) * 2.4 };
    var bob = (Math.abs(frontSwing) + Math.abs(backSwing)) * 0.9;

    var breathe = reduceMotion ? 1 : 1 + Math.sin(t / 2600) * 0.012;
    var headDip = reduceMotion ? 0 : Math.sin(t / 5200) * 1.1 - 0.3;
    var blinkPhase = t % 4300;
    var blink = K && blinkPhase > 4120 && blinkPhase < 4230;

    ctx.translate(0, -bob);
    turtleCore({ headDip: headDip }, mono, light, gait, breathe, blink, legLift);

    ctx.restore();
    ctx.restore();
  }

  // The pool reflection — a true mirror about the water-surface line `py`
  // (the same ground line the real turtle stands on). Drawn into an offscreen
  // buffer, then masked with soft alpha falloffs — vertical (fades fully to
  // transparent well above any bottom edge) and elliptical horizontal (fades
  // left/right) — so the mirror dissolves into the ACTUAL water gradient
  // already painted beneath it: no rectangle, no seams, no dark panel, and
  // the ripple breakup is soft wavy strokes rather than hard full-width bars.
  function turtleReflection(px, py, scaleIn, facing, light, mono, t, K) {
    if (!rbctx) return;
    var scale = scaleIn * TURTLE_SCALE;
    var rw = 150 * scale, rh = 150 * scale;

    rbctx.clearRect(0, 0, W, H);

    // --- the mirrored turtle, drawn into the buffer at full local alpha ---
    rbctx.save();
    rbctx.translate(0, 2 * py);
    rbctx.scale(1, -1);
    rbctx.translate(px, py - TURTLE_FOOT * scale);
    rbctx.scale(facing < 0 ? -scale : scale, scale);
    rbctx.globalAlpha = 0.34;
    var shellTop = desat(mix([34, 40, 33], [52, 44, 32], light), mono);
    var skin = desat(mix([70, 82, 60], [158, 138, 76], light * 0.55), mono);
    rbctx.fillStyle = rgb(shellTop);
    rbctx.beginPath();
    rbctx.moveTo(-35, 17);
    rbctx.bezierCurveTo(-41, -7, -28, -23, 1, -24);
    rbctx.bezierCurveTo(31, -23, 42, -8, 36, 16);
    rbctx.quadraticCurveTo(2, 24, -35, 17);
    rbctx.closePath(); rbctx.fill();
    rbctx.fillStyle = rgb(skin);
    rbctx.beginPath(); rbctx.ellipse(-45, -1, 12, 8, 0, 0, Math.PI * 2); rbctx.fill();
    rbctx.beginPath(); rbctx.ellipse(23, 8, 7, 6, -0.2, 0, Math.PI * 2); rbctx.fill();
    rbctx.beginPath(); rbctx.ellipse(-23, 8, 7.5, 6.2, 0.2, 0, Math.PI * 2); rbctx.fill();
    rbctx.restore();

    // --- soft ripple breakup: low-alpha wavy strokes, never a hard band ---
    rbctx.save();
    for (var i = 0; i < 5; i++) {
      var yy = py + 8 + i * (rh / 5.4);
      var wob = K ? Math.sin(t / 700 + i * 1.7) * 4 * scale : 0;
      rbctx.strokeStyle = rgb(mix(shellTop, SLATE, 0.4), 0.045 + i * 0.01);
      rbctx.lineWidth = 1.6 + i * 0.5;
      rbctx.beginPath();
      for (var x = -rw; x <= rw; x += 10) {
        var yw = yy + Math.sin((x + wob) / 44 + i * 1.15 + (K ? t / 950 : 0)) * (2 + i * 0.45);
        if (x === -rw) rbctx.moveTo(px + x, yw); else rbctx.lineTo(px + x, yw);
      }
      rbctx.stroke();
    }
    rbctx.restore();

    // --- feather pass 1: fade fully transparent well before the bottom ---
    rbctx.save();
    rbctx.globalCompositeOperation = "destination-in";
    var gv = rbctx.createLinearGradient(0, py, 0, py + rh);
    gv.addColorStop(0, "rgba(0,0,0,1)");
    gv.addColorStop(0.38, "rgba(0,0,0,0.85)");
    gv.addColorStop(0.62, "rgba(0,0,0,0.28)");
    gv.addColorStop(0.8, "rgba(0,0,0,0)");
    gv.addColorStop(1, "rgba(0,0,0,0)");
    rbctx.fillStyle = gv;
    rbctx.fillRect(0, 0, W, H);
    rbctx.restore();

    // --- feather pass 2: elliptical left/right falloff (no vertical seams —
    //     the ellipse is squashed so tall its own vertical falloff never
    //     shows within the reflection's height) ---
    rbctx.save();
    rbctx.globalCompositeOperation = "destination-in";
    rbctx.translate(px, py + rh * 0.5);
    rbctx.scale(1, 14);
    var gh = rbctx.createRadialGradient(0, 0, 0, 0, 0, rw);
    gh.addColorStop(0, "rgba(0,0,0,1)");
    gh.addColorStop(0.5, "rgba(0,0,0,1)");
    gh.addColorStop(0.8, "rgba(0,0,0,0.5)");
    gh.addColorStop(1, "rgba(0,0,0,0)");
    rbctx.fillStyle = gh;
    rbctx.fillRect(-100000, -100000, 200000, 200000);
    rbctx.restore();

    // composite the feathered buffer over the real water — it simply
    // dissolves into the water gradient already painted beneath it.
    ctx.drawImage(rbuf, 0, 0, W, H);
  }

  // ================= companions =================

  function frog(x, y, s, t, mono, K) {
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = rgb(MIRE, 0.28);
    ctx.beginPath(); ctx.ellipse(0, 12 * s, 20 * s, 5 * s, 0, 0, Math.PI * 2); ctx.fill();
    var hop = K ? Math.max(0, Math.sin(t / 900)) * 3 : 0;
    ctx.translate(0, -hop);
    ctx.scale(s, s);
    var c = desat([118, 150, 88], mono);
    var cD = desat([84, 112, 62], mono);
    ctx.fillStyle = rgb(c);
    ctx.beginPath(); ctx.ellipse(0, 1, 15, 10, 0, 0, Math.PI * 2); ctx.fill();
    // back haunches (tucked, springy)
    ctx.fillStyle = rgb(cD);
    ctx.beginPath(); ctx.ellipse(9, 5, 8, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-9, 5, 8, 7, 0, 0, Math.PI * 2); ctx.fill();
    // throat pulse — liveliness
    var pulse = K ? (0.5 + 0.5 * Math.sin(t / 260)) : 0.4;
    ctx.fillStyle = rgb(mix(c, [220, 230, 180], 0.3), 0.7);
    ctx.beginPath(); ctx.ellipse(0, 6, 4 + pulse * 1.6, 3 + pulse * 1.4, 0, 0, Math.PI * 2); ctx.fill();
    // eyes on top, big and alert
    ctx.fillStyle = rgb(c);
    ctx.beginPath(); ctx.arc(-7, -8, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(7, -8, 5, 0, Math.PI * 2); ctx.fill();
    var blink = K && (t % 3600) > 3450;
    ctx.fillStyle = rgb([16, 16, 12]);
    if (!blink) {
      ctx.beginPath(); ctx.arc(-7, -8, 2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(7, -8, 2, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.strokeStyle = rgb(c); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-10, -8); ctx.lineTo(-4, -8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(4, -8); ctx.lineTo(10, -8); ctx.stroke();
    }
    // front legs, small & propped
    ctx.strokeStyle = rgb(c); ctx.lineWidth = 3; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(11, 4); ctx.lineTo(17, 10); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-11, 4); ctx.lineTo(-17, 10); ctx.stroke();
    ctx.restore();
    ctx.restore();
  }

  function heron(x, y, s, t, mono, K) {
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = rgb(MIRE, 0.25);
    ctx.beginPath(); ctx.ellipse(0, 47 * s, 9 * s, 3 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.scale(s, s);
    var c = desat([176, 188, 190], mono);
    var cD = desat([120, 132, 136], mono);
    // classic one-legged still stance
    ctx.strokeStyle = rgb(cD); ctx.lineWidth = 2.6; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(-2, 0); ctx.lineTo(-2, 46); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(3, -2); ctx.lineTo(6, 20); ctx.lineTo(2, 24); ctx.stroke();
    // body, close-held wings
    ctx.fillStyle = rgb(c);
    ctx.beginPath(); ctx.ellipse(0, -10, 11, 19, -0.06, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = rgb(cD, 0.5); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-6, -22); ctx.quadraticCurveTo(-10, -6, -4, 6); ctx.stroke();
    // long S neck, drawn taut and still
    ctx.strokeStyle = rgb(c); ctx.lineWidth = 5; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(1, -24);
    ctx.bezierCurveTo(-7, -38, 8, -46, 3, -60);
    ctx.stroke();
    // head + dagger beak
    ctx.fillStyle = rgb(c);
    ctx.beginPath(); ctx.ellipse(3, -62, 5.5, 4.6, 0.1, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = rgb(mix([210, 190, 120], AMBER, 0.3)); ctx.lineWidth = 2.4; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(7, -62); ctx.lineTo(23, -60); ctx.stroke();
    // one slow blink — the only motion she allows herself
    var blink = K && (t % 6000) > 5820;
    if (blink) { ctx.strokeStyle = rgb(cD); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(0, -63); ctx.lineTo(6, -62.5); ctx.stroke(); }
    else { ctx.fillStyle = rgb([14, 15, 14]); ctx.beginPath(); ctx.arc(1, -63, 1.1, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
    ctx.restore();
  }

  function beaver(x, y, s, t, mono, K) {
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = rgb(MIRE, 0.28);
    ctx.beginPath(); ctx.ellipse(4, 15 * s, 24 * s, 5 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.scale(s, s);
    var c = desat([90, 68, 46], mono), cD = desat([64, 46, 30], mono);
    var breathe = K ? 1 + Math.sin(t / 2400) * 0.02 : 1;
    ctx.save(); ctx.scale(1, breathe);
    // flat paddle tail
    ctx.fillStyle = rgb(cD);
    ctx.beginPath(); ctx.ellipse(22, 10, 13, 7, 0.15, 0, Math.PI * 2); ctx.fill();
    // body, low and stout
    ctx.fillStyle = rgb(c);
    ctx.beginPath(); ctx.ellipse(-2, 4, 22, 14, 0, 0, Math.PI * 2); ctx.fill();
    // head
    ctx.beginPath(); ctx.ellipse(-24, -1, 10, 8.5, 0, 0, Math.PI * 2); ctx.fill();
    // small round ear
    ctx.fillStyle = rgb(cD);
    ctx.beginPath(); ctx.arc(-27, -8, 2.6, 0, Math.PI * 2); ctx.fill();
    // eye
    ctx.fillStyle = rgb([14, 14, 12]);
    ctx.beginPath(); ctx.arc(-28, -2, 1.4, 0, Math.PI * 2); ctx.fill();
    // front feet, tucked
    ctx.fillStyle = rgb(cD);
    ctx.beginPath(); ctx.ellipse(-8, 13, 6, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  function crow(x, y, s, t, mono, K) {
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = rgb(MIRE, 0.26);
    ctx.beginPath(); ctx.ellipse(0, 15 * s, 9 * s, 3 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.scale(s, s);
    var c = desat([22, 22, 24], mono);
    var hop = K ? Math.sin(t / 1300) * 1.2 : 0;
    ctx.translate(0, hop);
    // legs
    ctx.strokeStyle = rgb(c); ctx.lineWidth = 1.6; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(-2, 6); ctx.lineTo(-2, 16); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(3, 6); ctx.lineTo(3, 16); ctx.stroke();
    // body, close feathers
    ctx.fillStyle = rgb(c);
    ctx.beginPath(); ctx.ellipse(0, -2, 10, 12, 0.1, 0, Math.PI * 2); ctx.fill();
    // head + beak
    ctx.beginPath(); ctx.ellipse(-8, -14, 6.5, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-13, -14); ctx.lineTo(-21, -12); ctx.lineTo(-13, -10.5); ctx.closePath(); ctx.fill();
    // a single pale eye glint
    ctx.fillStyle = rgb(PALE, 0.6);
    ctx.beginPath(); ctx.arc(-9, -15.5, 0.9, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // Fen — only as memory / the open place. A faint warm outline, never solid.
  function fenGhost(x, y, s, light, mono, t, K) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    var pulse = K ? 0.5 + 0.5 * Math.sin(t / 2200) : 0.6;
    var a = (0.20 + light * 0.16) * (0.75 + pulse * 0.25);
    ctx.strokeStyle = rgb(mix(GOLD, WARM, 0.4), a);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-36, 20);
    ctx.bezierCurveTo(-42, -6, -30, -22, 0, -23);
    ctx.bezierCurveTo(30, -22, 42, -6, 36, 20);
    ctx.quadraticCurveTo(0, 27, -36, 20);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath(); ctx.ellipse(-44, 1, 10, 7, 0, 0, Math.PI * 2); ctx.stroke();
    // a soft warm haze inside — presence, not a body
    var g = ctx.createRadialGradient(0, -4, 0, 0, -4, 46);
    g.addColorStop(0, rgb(WARM, 0.05 * (light + 0.3)));
    g.addColorStop(1, rgb(WARM, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, -4, 46, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // ================= weather / feedback =================

  function rain(t, amt, K, mono) {
    if (amt <= 0.01) return;
    var wind = -3.4;
    ctx.strokeStyle = rgb(desat([190, 205, 212], mono * 0.3), 0.30 * amt);
    ctx.lineWidth = 1.3;
    var n = ((amt * RAIN_N) | 0);
    var speed = K ? 1 : 0.15;
    for (var i = 0; i < n; i++) {
      var r = RAINT[i];
      var x = r.x * W + ((t * 0.5 * speed * r.s) % (W + 60)) * 0 ; // horizontal drift handled via wind below
      var y = (r.y * H + t * 0.7 * speed * r.s) % (H + 40) - 20;
      var xx = r.x * W + wind * (y / H) * 30;
      ctx.beginPath(); ctx.moveTo(xx, y); ctx.lineTo(xx + wind, y + 15); ctx.stroke();
    }
  }

  function lightning(t, mono, active) {
    if (!active) return;
    var cyc = t % 9000;
    var flash = 0;
    if (cyc > 4200 && cyc < 4260) flash = 1 - Math.abs(cyc - 4230) / 30;
    else if (cyc > 4340 && cyc < 4420) flash = (1 - Math.abs(cyc - 4380) / 40) * 0.6;
    if (flash <= 0) return;
    ctx.fillStyle = rgb([200, 210, 220], 0.10 * flash);
    ctx.fillRect(0, 0, W, H);
  }

  function ripples(touches, warmth) {
    if (!touches) return;
    for (var i = 0; i < touches.length; i++) {
      var tc = touches[i];
      var life = clamp(tc.age / 950, 0, 1);
      if (life >= 1) continue;
      var ease = 1 - (1 - life) * (1 - life);
      var r = 6 + ease * 86;
      var a = 0.42 * (1 - life) * (1 - life);
      ctx.strokeStyle = rgb(WARM, a);
      ctx.lineWidth = 2.2 * (1 - life) + 0.3;
      ctx.beginPath(); ctx.arc(tc.x, tc.y, r, 0, Math.PI * 2); ctx.stroke();
      if (life < 0.4) {
        ctx.strokeStyle = rgb(mix(WARM, GOLD, 0.3), a * 0.6);
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(tc.x, tc.y, r * 0.55, 0, Math.PI * 2); ctx.stroke();
      }
    }
  }

  function vignette(light, env, mono) {
    var edge = env === "log" ? mix(MIRE, [60, 42, 24], 0.4) : MIRE;
    edge = desat(edge, mono * 0.3);
    var g = ctx.createRadialGradient(W / 2, H * 0.52, H * 0.28, W / 2, H * 0.52, H * 0.92);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, rgb(edge, env === "storm" ? 0.62 : 0.5));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }

  // ================= environments =================
  // Each returns the turtle anchor {x, y, scale}.

  function envBog(world, light, mono, K, horizon) {
    horizonHaze(horizon, light, mono, "bog");
    // still cold mist band
    var mg = ctx.createLinearGradient(0, horizon - 14, 0, horizon + 30);
    mg.addColorStop(0, rgb(SLATE, 0));
    mg.addColorStop(0.5, rgb(desat(SLATE, mono), 0.10));
    mg.addColorStop(1, rgb(SLATE, 0));
    ctx.fillStyle = mg; ctx.fillRect(0, horizon - 14, W, 44);

    var colFar = desat(mix(REED, MIRE, 0.55), mono), colNear = desat(mix(REED, REEDL, 0.35), mono);
    reedBand(0, 10, 0, W * 0.22, horizon - 2, 14, 30, colFar, colNear, 1.4, 2, 0.18, 0.4, 3, world.t, K);
    reedBand(40, 48, W * 0.8, W, horizon - 2, 14, 34, colFar, colNear, 1.4, 2, 0.18, 0.4, 3, world.t, K);

    var x0 = W * 0.16, x1 = W * 0.74;
    var surf = drawLog(x0, x1, horizon + 6, light, mono, K, world.t);
    var tf = 0.66; // turtle near the warm/kept end; the wide open stretch is the point
    return { x: x0 + (x1 - x0) * tf, y: surf(tf), scale: 1, onLog: { x0: x0, x1: x1, surf: surf } };
  }

  function envWetland(world, light, mono, K, horizon) {
    horizonHaze(horizon, light, mono, "wetland");
    var colFar = desat(mix(REED, MIRE, 0.5), mono), colNear = desat(mix(REED, REEDL, 0.25), mono);
    reedBand(0, 18, 0, W, horizon - 2, 12, 26, colFar, colNear, 1.2, 1.8, 0.14, 0.30, 3.5, world.t, K);

    var cx = drawPath(horizon, world.progress, mono, light);
    var gap = { cx: cx, w: W * 0.22 };
    var colFar2 = desat(mix(REED, MIRE, 0.35), mono), colNear2 = desat(mix(REEDL, GOLD, light * 0.3), mono);
    reedBand(18, 50, W * 0.06, W * 0.94, horizon + 2, 26, 62, colFar2, colNear2, 2.2, 3.4, 0.42, 0.75, 8, world.t, K, gap);

    var ty = horizon + 6 + Math.sin(clamp(world.progress, 0, 1) * Math.PI) * -2;
    return { x: cx, y: ty, scale: 1, gap: gap };
  }

  function envStream(world, light, mono, K, horizon) {
    horizonHaze(horizon, light, mono, "stream");
    var colFar = desat(mix(REED, MIRE, 0.45), mono), colNear = desat(mix(REED, REEDL, 0.3), mono);
    reedBand(0, 14, 0, W, horizon - 4, 10, 22, colFar, colNear, 1.2, 1.8, 0.14, 0.28, 3, world.t, K);

    var stones = [W * 0.22, W * 0.42, W * 0.6, W * 0.78];
    drawStones(stones, horizon + 10, mono, light);

    var colNear2 = desat(mix(REEDL, GOLD, light * 0.2), mono);
    reedBand(20, 40, -W * 0.06, W * 0.18, horizon + 30, 40, 78, colFar, colNear2, 3, 4.6, 0.55, 0.85, 5, world.t, K, null, 4);
    reedBand(40, 60, W * 0.82, W * 1.06, horizon + 30, 40, 78, colFar, colNear2, 3, 4.6, 0.55, 0.85, 5, world.t, K, null, -4);

    var f = clamp(world.progress, 0, 1);
    var tx = W * (0.18 + 0.64 * f);
    var ty = horizon + 8 + Math.sin(f * Math.PI * 3.1) * 2.5;
    return { x: tx, y: ty, scale: 0.94, current: true };
  }

  function envPool(world, light, mono, K, horizon) {
    horizonHaze(horizon, light, mono, "pool");
    // deliberately spare — one or two far reeds, most of the frame is stillness
    var colFar = desat(mix(REED, MIRE, 0.55), mono);
    reedBand(2, 5, W * 0.03, W * 0.16, horizon - 2, 16, 30, colFar, colFar, 1.2, 1.4, 0.14, 0.2, 1.4, world.t, K);
    reedBand(9, 11, W * 0.84, W * 0.97, horizon - 2, 16, 30, colFar, colFar, 1.2, 1.4, 0.14, 0.2, 1.4, world.t, K);
    return { x: W * 0.46, y: horizon + 14, scale: 1.02, reflect: true };
  }

  function envStorm(world, light, mono, K, horizon) {
    // lower, heavier sky presence — storm horizon sits higher on screen
    var colFar = desat(mix(REED, MIRE, 0.35), 1);
    var colNear = desat(mix(REED, [40, 46, 40], 0.2), 1);
    reedBand(0, 34, 0, W, horizon + 4, 30, 72, colFar, colNear, 2, 3.6, 0.4, 0.7, 22, world.t, K, null, K ? 0 : -6);
    reedBand(34, 60, -W * 0.05, W * 1.05, horizon + 26, 46, 96, colFar, colNear, 2.6, 4.4, 0.45, 0.78, 30, world.t, K, null, 10);

    var f = clamp(world.progress, 0, 1);
    var lean = K ? Math.sin(world.t / 500) * 1.4 : 0;
    var tx = W * (0.24 + 0.5 * f);
    var ty = horizon + 34;
    return { x: tx, y: ty, scale: 1, lean: -6 + lean, storm: true };
  }

  function envLog(world, light, mono, K, horizon) {
    horizonHaze(horizon, light, mono, "log");
    var colFar = desat(mix(REEDL, GOLD, 0.3), mono), colNear = desat(mix(REEDL, GOLD, 0.55), mono);
    reedBand(0, 14, W * 0.04, W * 0.3, horizon - 2, 12, 24, colFar, colNear, 1.3, 1.9, 0.16, 0.36, 3, world.t, K);
    reedBand(50, 64, W * 0.7, W * 0.98, horizon - 2, 14, 30, colFar, colNear, 1.3, 2, 0.18, 0.4, 3, world.t, K);

    var x0 = W * 0.14, x1 = W * 0.8;
    var surf = drawLog(x0, x1, horizon + 8, light, mono, K, world.t);
    var openF = 0.28, turtleF = 0.7;
    return { x: x0 + (x1 - x0) * turtleF, y: surf(turtleF), scale: 1, onLog: { x0: x0, x1: x1, surf: surf, openF: openF } };
  }

  // ================= companions dispatch =================

  function drawCast(cast, horizon, world, mono, K, gapInfo) {
    if (!cast) return;
    for (var i = 0; i < cast.length; i++) {
      var c = cast[i];
      var cx = W * (c.x != null ? c.x : 0.7);
      if (c.who === "frog") {
        var fy = horizon + 30;
        frog(cx * 0.72 + W * 0.1, fy, 1.7, world.t, mono, K);
      } else if (c.who === "heron") {
        // Stand clearly beside the turtle, never on its path: the wetland
        // traversal (envWetland) tops out at x = W*0.72, so anchor the heron
        // well past that with a firm gap, and ground her foot on the
        // horizon line itself (not far below it) so the leg never reads as
        // planted underground or skewered through the turtle's shell.
        var hs = 1.95;
        var hx = W * 0.87;
        var footY = horizon + 4;
        heron(hx, footY - 46 * hs, hs, world.t, mono, K);
      } else if (c.who === "beaver") {
        beaver(cx * 0.7 + W * 0.08, horizon + 26, 1.4, world.t, mono, K);
      } else if (c.who === "crow") {
        crow(clamp(cx, W * 0.55, W * 0.85), horizon - 46, 1.5, world.t, mono, K);
      } else if (c.who === "fen") {
        // placed narratively in the log's open end, not at the generic slot
        continue; // handled by caller once log anchor is known
      }
    }
  }

  // ================= master draw =================

  function draw(world) {
    if (!ctx || !W || !H) return;
    var light = clamp(world.light || 0, 0, 1);
    var fx = world.fx || {};
    var mono = clamp(fx.mono || 0, 0, 1);
    var rainAmt = clamp(fx.rain || 0, 0, 1);
    var K = world.reduceMotion ? 0 : 1;
    var env = world.env || "bog";
    var t = world.t || 0;

    var horizon = H * (env === "storm" ? 0.56 : env === "log" ? 0.60 : 0.61);

    ctx.clearRect(0, 0, W, H);
    skyGrad(light, mono, env);
    clouds(light, mono, env, t, K);
    sunGlow(light, mono, horizon, env);
    waterGrad(t, light, mono, horizon, env, K);
    // re-assert sun bloom lightly over the water for continuity on 'log'
    if (env === "log") sunGlow(light, mono, horizon, env);

    var anchor;
    if (env === "wetland") anchor = envWetland(world, light, mono, K, horizon);
    else if (env === "stream") anchor = envStream(world, light, mono, K, horizon);
    else if (env === "pool") anchor = envPool(world, light, mono, K, horizon);
    else if (env === "storm") anchor = envStorm(world, light, mono, K, horizon);
    else if (env === "log") anchor = envLog(world, light, mono, K, horizon);
    else anchor = envBog(world, light, mono, K, horizon);

    // pool reflection sits on the water surface, before the turtle itself
    var scaleBase = clamp(W / 900, 0.72, 1.4);
    var facing = world.turtle ? (world.turtle.facing || 1) : 1;
    if (anchor.reflect) {
      turtleReflection(anchor.x, anchor.y, scaleBase * anchor.scale, facing, light, mono, t, K);
    }

    // companions (frog/heron) — fen is placed on the log's open end below
    drawCast(world.cast, horizon, world, mono, K);
    if (anchor.onLog && world.cast) {
      for (var i = 0; i < world.cast.length; i++) {
        if (world.cast[i].who === "fen") {
          var of = anchor.onLog.openF != null ? anchor.onLog.openF : 0.3;
          var ox = anchor.onLog.x0 + (anchor.onLog.x1 - anchor.onLog.x0) * of;
          fenGhost(ox, anchor.onLog.surf(of) - 12, 1.5, light, mono, t, K);
        }
      }
    } else if (env === "bog") {
      // reveal 0: the open place exists but stays wholly empty — no ghost.
    }

    // the turtle
    var gait = world.turtle ? (world.turtle.gait || 0) : 0;
    var warmth = clamp(world.warmth || 0, 0, 1.4);
    if (anchor.storm) {
      ctx.save();
      ctx.translate(anchor.x, anchor.y);
      ctx.rotate((anchor.lean || 0) * Math.PI / 180);
      turtle(0, 0, scaleBase * anchor.scale, facing, light, warmth, mono, gait, t, K, world.reduceMotion);
      ctx.restore();
    } else {
      turtle(anchor.x, anchor.y, scaleBase * anchor.scale, facing, light, warmth, mono, gait, t, K, world.reduceMotion);
    }

    // foreground framing reeds — closest layer, drawn over the scene edges
    if (env === "wetland" || env === "stream" || env === "log") {
      var colFarF = desat(mix(REED, MIRE, 0.2), mono), colNearF = desat(mix(REEDL, env === "log" ? GOLD : REED, 0.4), mono);
      reedBand(60, 72, -W * 0.06, W * 0.2, H + 6, 90, 170, colFarF, colNearF, 4, 7, 0.6, 0.92, 6, t, K);
      reedBand(60, 72, W * 0.82, W * 1.06, H + 6, 90, 170, colFarF, colNearF, 4, 7, 0.6, 0.92, 6, t, K);
    } else if (env === "storm") {
      var colFarS = desat(mix(REED, MIRE, 0.15), 1), colNearS = desat(mix(REED, SILT, 0.2), 1);
      reedBand(60, 72, -W * 0.08, W * 0.24, H + 6, 110, 190, colFarS, colNearS, 5, 8, 0.65, 0.95, 26, t, K, null, K ? 0 : -10);
      reedBand(60, 72, W * 0.78, W * 1.08, H + 6, 110, 190, colFarS, colNearS, 5, 8, 0.65, 0.95, 26, t, K, null, K ? 0 : 10);
    }

    rain(t, rainAmt, K, mono);
    lightning(t, mono, env === "storm" && K);
    ripples(world.touches, warmth);
    vignette(light, env, mono);
  }

  TW.Render = { init: init, resize: resize, draw: draw, lightColor: lightColor };
})(window.TW = window.TW || {});
