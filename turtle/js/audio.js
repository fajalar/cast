/* audio.js — synthesized WebAudio ambient. Off by default. No external files.
 * Never blocks or errors when audio is unavailable.
 */
(function (TW) {
  var actx = null, master = null, enabled = false, built = false;
  var padOsc = [], padGain = null, noise = null, noiseGain = null, noiseFilter = null, warmOsc = null, warmGain = null;

  function init() {
    if (actx) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      actx = new AC();
      master = actx.createGain(); master.gain.value = 0; master.connect(actx.destination);
    } catch (e) { actx = null; }
  }

  function buildGraph() {
    if (built || !actx) return; built = true;
    // low pad — two detuned oscillators
    padGain = actx.createGain(); padGain.gain.value = 0.0; padGain.connect(master);
    [110, 110.4, 165].forEach(function (f) {
      var o = actx.createOscillator(); o.type = "sine"; o.frequency.value = f;
      var g = actx.createGain(); g.gain.value = 0.12;
      o.connect(g); g.connect(padGain); o.start(); padOsc.push(o);
    });
    // wind/rain noise through lowpass
    var buf = actx.createBuffer(1, actx.sampleRate * 2, actx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noise = actx.createBufferSource(); noise.buffer = buf; noise.loop = true;
    noiseFilter = actx.createBiquadFilter(); noiseFilter.type = "lowpass"; noiseFilter.frequency.value = 400;
    noiseGain = actx.createGain(); noiseGain.gain.value = 0.0;
    noise.connect(noiseFilter); noiseFilter.connect(noiseGain); noiseGain.connect(master); noise.start();
    // warm tone for the ending
    warmOsc = actx.createOscillator(); warmOsc.type = "triangle"; warmOsc.frequency.value = 330;
    warmGain = actx.createGain(); warmGain.gain.value = 0.0;
    warmOsc.connect(warmGain); warmGain.connect(master); warmOsc.start();
  }

  function setEnabled(on) {
    enabled = on;
    if (!actx) return;
    if (actx.state === "suspended") actx.resume();
    buildGraph();
    master.gain.setTargetAtTime(on ? 0.5 : 0.0, actx.currentTime, 0.6);
  }

  function update(world) {
    if (!actx || !enabled || !built) return;
    var now = actx.currentTime;
    // pad swells with light
    padGain.gain.setTargetAtTime(0.12 + world.light * 0.18, now, 0.8);
    padOsc[2] && padOsc[2].frequency.setTargetAtTime(160 + world.light * 40, now, 1.2);
    // rain
    var rain = (world.fx && world.fx.rain) || 0;
    noiseGain.gain.setTargetAtTime(0.02 + rain * 0.22, now, 0.5);
    noiseFilter.frequency.setTargetAtTime(300 + rain * 1400, now, 0.5);
    // warmth tone at the end
    warmGain.gain.setTargetAtTime(world.light > 0.5 ? (world.light - 0.5) * 0.16 : 0, now, 1.0);
  }

  function tickle(x, y, warmth) {
    if (!actx || !enabled || !built) return;
    try {
      var o = actx.createOscillator(); o.type = "sine";
      var base = 520 + Math.random() * 220;
      o.frequency.value = base;
      var g = actx.createGain(); g.gain.value = 0.0;
      o.connect(g); g.connect(master);
      var now = actx.currentTime;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.08, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
      o.frequency.exponentialRampToValueAtTime(base * 0.8, now + 0.5);
      o.start(now); o.stop(now + 0.55);
    } catch (e) {}
  }

  TW.Audio = { init: init, setEnabled: setEnabled, update: update, tickle: tickle };
})(window.TW = window.TW || {});
