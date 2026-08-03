/* render.js — all canvas drawing for "The Warmth He Kept"
 * Minimalist vector, Florence-like. Pure function of the read-only `world`.
 */
(function (TW) {
  var COLD = [74, 107, 122];   // guilt / grief
  var GOLD = [233, 184, 99];   // forgiveness
  var MIRE = [11, 18, 16];
  var SILT = [22, 34, 27];
  var REED = [60, 82, 63];
  var REEDL = [94, 122, 90];
  var PALE = [232, 228, 213];
  var BLOOD = [178, 74, 56];

  function lerp(a, b, t) { return a + (b - a) * t; }
  function mix(c1, c2, t) { return [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)]; }
  function rgb(c, a) { return "rgba(" + (c[0] | 0) + "," + (c[1] | 0) + "," + (c[2] | 0) + "," + (a == null ? 1 : a) + ")"; }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  var ctx, W = 0, H = 0, DPR = 1, cv;

  function init(canvas) { cv = canvas; ctx = canvas.getContext("2d"); }
  function resize(w, h, dpr) { W = w; H = h; DPR = dpr; }

  function lightColor(v) { return rgb(mix(COLD, GOLD, clamp(v, 0, 1))); }

  // Desaturate a color toward its luminance by amount m (0..1) — storm mono.
  function desat(c, m) {
    var l = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
    return [lerp(c[0], l, m), lerp(c[1], l, m), lerp(c[2], l, m)];
  }

  function sky(light, mono) {
    var top = desat(mix([26, 34, 42], [58, 46, 40], light), mono);
    var hor = desat(mix(COLD, GOLD, light), mono);
    var g = ctx.createLinearGradient(0, 0, 0, H * 0.62);
    g.addColorStop(0, rgb(top));
    g.addColorStop(1, rgb(mix(hor, [MIRE[0], MIRE[1], MIRE[2]], 0.2)));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H * 0.62);
  }

  function water(t, light, mono, horizon) {
    var base = desat(mix([16, 26, 30], mix(COLD, GOLD, light * 0.8), 0.5), mono);
    var g = ctx.createLinearGradient(0, horizon, 0, H);
    g.addColorStop(0, rgb(mix(base, GOLD, light * 0.25)));
    g.addColorStop(1, rgb(MIRE));
    ctx.fillStyle = g; ctx.fillRect(0, horizon, W, H - horizon);
    // shimmer lines
    ctx.save();
    var shimmer = desat(mix([120, 150, 150], GOLD, light), mono);
    for (var i = 0; i < 7; i++) {
      var y = horizon + (H - horizon) * (0.08 + i * 0.13);
      var a = 0.05 + 0.05 * Math.sin(t / 900 + i);
      ctx.strokeStyle = rgb(shimmer, a);
      ctx.lineWidth = Math.max(1, DPR);
      ctx.beginPath();
      for (var x = 0; x <= W; x += 12) {
        var yy = y + Math.sin(x / 60 + t / 700 + i) * (2 + i * 0.6);
        if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function reeds(t, light, mono, reduceMotion) {
    var n = 26;
    var col = desat(mix(REED, REEDL, 0.3 + light * 0.4), mono);
    for (var i = 0; i < n; i++) {
      var seed = i * 12.9898;
      var x = ((Math.sin(seed) * 43758.5453) % 1 + 1) % 1 * W;
      var h = H * (0.16 + ((Math.sin(seed * 1.7) * 1000) % 1 + 1) % 1 * 0.22);
      var base = H * 0.64 + (i % 5) * 6;
      var sway = reduceMotion ? 0 : Math.sin(t / 1100 + i) * (8 + h * 0.02);
      var far = (i % 3 === 0);
      ctx.strokeStyle = rgb(far ? desat(mix(col, MIRE, 0.4), mono) : col, far ? 0.5 : 0.8);
      ctx.lineWidth = far ? 2 : 3;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x, base);
      ctx.quadraticCurveTo(x + sway * 0.5, base - h * 0.6, x + sway, base - h);
      ctx.stroke();
    }
  }

  // --- The painted turtle ---
  function turtle(px, py, scale, facing, light, warmth, mono, gait) {
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(facing < 0 ? -scale : scale, scale);
    var bob = Math.sin(gait) * 2;
    ctx.translate(0, bob);

    // warmth bloom under him
    if (warmth > 0.01) {
      var r = 120 + warmth * 90;
      var g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, rgb([255, 232, 176], 0.28 * warmth));
      g.addColorStop(1, rgb([255, 232, 176], 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
    }

    var shellCol = desat(mix([32, 40, 34], [46, 40, 30], light), mono);
    var scute = desat(mix([54, 66, 54], mix(GOLD, [80, 90, 70], 0.4), light), mono);
    var skin = desat(mix([70, 78, 60], [150, 130, 70], light * 0.5), mono);

    // back legs
    ctx.fillStyle = rgb(skin);
    ctx.beginPath(); ctx.ellipse(18, 20, 10, 6, -0.3, 0, 7); ctx.fill();
    // shell dome
    ctx.beginPath();
    ctx.moveTo(-34, 22);
    ctx.bezierCurveTo(-40, -18, 40, -18, 34, 22);
    ctx.closePath();
    ctx.fillStyle = rgb(shellCol); ctx.fill();
    // scute ridges
    ctx.strokeStyle = rgb(scute, 0.55); ctx.lineWidth = 2;
    for (var s = -2; s <= 2; s++) {
      ctx.beginPath();
      ctx.moveTo(s * 12, 20);
      ctx.quadraticCurveTo(s * 12 * 0.6, -14, s * 5, -13);
      ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(-30, 6); ctx.quadraticCurveTo(0, -6, 30, 6); ctx.stroke();
    // marginal scutes — the red-orange, used with restraint
    ctx.fillStyle = rgb(desat(BLOOD, mono), 0.9);
    for (var m = -3; m <= 3; m++) {
      ctx.beginPath();
      ctx.ellipse(m * 10, 21, 4, 3, 0, 0, 7); ctx.fill();
    }
    // front leg
    ctx.fillStyle = rgb(skin);
    ctx.beginPath(); ctx.ellipse(-22, 20, 11, 6, 0.3, 0, 7); ctx.fill();
    // head
    ctx.beginPath(); ctx.ellipse(-40, 4, 12, 9, -0.15, 0, 7); ctx.fill();
    // yellow stripes
    ctx.strokeStyle = rgb(desat([210, 190, 90], mono), 0.8); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(-48, 0); ctx.lineTo(-34, 1); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-48, 7); ctx.lineTo(-34, 7); ctx.stroke();
    // eye
    ctx.fillStyle = rgb([12, 14, 12]);
    ctx.beginPath(); ctx.arc(-46, 2, 1.8, 0, 7); ctx.fill();

    ctx.restore();
  }

  // --- Companions (simple distinct silhouettes) ---
  function frog(x, y, s, t, mono) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    var c = desat([120, 150, 90], mono);
    ctx.fillStyle = rgb(c);
    ctx.beginPath(); ctx.ellipse(0, 0, 16, 11, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-8, -9, 5, 5, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(8, -9, 5, 5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = rgb([12, 14, 12]);
    ctx.beginPath(); ctx.arc(-8, -10, 1.8, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(8, -10, 1.8, 0, 7); ctx.fill();
    // legs
    ctx.strokeStyle = rgb(c); ctx.lineWidth = 4; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(12, 6); ctx.lineTo(20, 12); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-12, 6); ctx.lineTo(-20, 12); ctx.stroke();
    ctx.restore();
  }
  function heron(x, y, s, t, mono, reduceMotion) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    var c = desat([170, 185, 190], mono);
    ctx.strokeStyle = rgb(c); ctx.lineWidth = 3; ctx.lineCap = "round";
    // legs
    ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(-4, 46); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(6, 46); ctx.stroke();
    // body
    ctx.fillStyle = rgb(c);
    ctx.beginPath(); ctx.ellipse(0, -8, 12, 20, 0, 0, 7); ctx.fill();
    // neck (S curve)
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(2, -22);
    ctx.bezierCurveTo(-6, -40, 10, -46, 4, -60); ctx.stroke();
    // head + beak
    ctx.fillStyle = rgb(c);
    ctx.beginPath(); ctx.ellipse(4, -62, 6, 5, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = rgb(desat([210, 190, 90], mono)); ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(8, -62); ctx.lineTo(24, -60); ctx.stroke();
    ctx.restore();
  }
  function fenGhost(x, y, s, light, mono) {
    // Fen — only as memory/open place. Faint, warm.
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.globalAlpha = 0.30 + light * 0.25;
    var shell = desat(mix([46, 40, 30], GOLD, light * 0.6), mono);
    ctx.fillStyle = rgb(shell, 0.5);
    ctx.beginPath(); ctx.moveTo(-30, 20); ctx.bezierCurveTo(-36, -16, 36, -16, 30, 20); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawLog(x, y, w, light, mono, openPlace) {
    var c = desat(mix([48, 40, 32], [70, 55, 38], light), mono);
    ctx.fillStyle = rgb(c);
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y);
    ctx.quadraticCurveTo(x, y - 12, x + w / 2, y);
    ctx.quadraticCurveTo(x, y + 18, x - w / 2, y);
    ctx.fill();
    // bark lines
    ctx.strokeStyle = rgb(desat([30, 24, 18], mono), 0.5); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x - w / 2 + 8, y - 2); ctx.lineTo(x + w / 2 - 8, y - 2); ctx.stroke();
  }

  function rain(t, amt) {
    if (amt <= 0.01) return;
    ctx.strokeStyle = rgb([180, 200, 210], 0.28 * amt);
    ctx.lineWidth = 1.4;
    var n = (amt * 140) | 0;
    for (var i = 0; i < n; i++) {
      var seed = (i * 97 + ((t / 40) | 0) * 13) % 1000;
      var x = (seed / 1000) * W;
      var y = ((seed * 7.3 + t * 0.6) % H);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 3, y + 16); ctx.stroke();
    }
  }

  function ripples(touches, t, warmth) {
    if (!touches) return;
    for (var i = 0; i < touches.length; i++) {
      var tc = touches[i];
      var age = tc.age;
      var life = clamp(age / 900, 0, 1);
      if (life >= 1) continue;
      var r = 8 + life * 90;
      ctx.strokeStyle = rgb([255, 232, 176], 0.5 * (1 - life));
      ctx.lineWidth = 2 * (1 - life);
      ctx.beginPath(); ctx.arc(tc.x, tc.y, r, 0, 7); ctx.stroke();
    }
  }

  function vignette(light) {
    var g = ctx.createRadialGradient(W / 2, H * 0.55, H * 0.3, W / 2, H * 0.55, H * 0.9);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, rgb(MIRE, 0.55));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }

  function draw(world) {
    if (!ctx) return;
    var light = world.light, mono = (world.fx && world.fx.mono) || 0;
    var horizon = H * 0.62;
    ctx.clearRect(0, 0, W, H);

    sky(light, mono);
    water(world.t, light, mono, horizon);

    // sun / warmth on horizon grows with light
    if (light > 0.2) {
      var sr = 40 + light * 120;
      var sg = ctx.createRadialGradient(W * 0.7, horizon - 10, 0, W * 0.7, horizon - 10, sr);
      sg.addColorStop(0, rgb(GOLD, 0.5 * light));
      sg.addColorStop(1, rgb(GOLD, 0));
      ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(W * 0.7, horizon - 10, sr, 0, 7); ctx.fill();
    }

    reeds(world.t, light, mono, world.reduceMotion);

    // environment-specific ground element
    var tx = W * (0.2 + 0.5 * world.progress);
    var ty = horizon + 8;
    if (world.env === "log" || world.env === "bog") {
      drawLog(W * 0.5, horizon + 6, W * 0.42, light, mono);
      if (world.env === "log") fenGhost(W * 0.66, horizon - 2, 0.7, light, mono);
      tx = W * 0.42; ty = horizon - 4;
    }
    if (world.env === "pool") {
      // reflection of turtle handled by drawing a faint flipped shape
    }

    // companions
    if (world.cast) {
      for (var i = 0; i < world.cast.length; i++) {
        var c = world.cast[i];
        var cx = W * (c.x != null ? c.x : 0.7), cy = horizon + (c.y != null ? c.y : 6);
        if (c.who === "frog") frog(cx, cy, 1, world.t, mono);
        else if (c.who === "heron") heron(cx, horizon - 30, 1, world.t, mono, world.reduceMotion);
        else if (c.who === "fen") fenGhost(cx, cy, 0.8, light, mono);
      }
    }

    // the turtle
    var scale = clamp(W / 900, 0.7, 1.4);
    turtle(tx, ty, scale, world.turtle ? world.turtle.facing : 1, light, world.warmth || 0, mono, world.turtle ? world.turtle.gait : 0);

    ripples(world.touches, world.t, world.warmth);
    rain(world.t, (world.fx && world.fx.rain) || 0);
    vignette(light);
  }

  TW.Render = { init: init, resize: resize, draw: draw, lightColor: lightColor };
})(window.TW = window.TW || {});
