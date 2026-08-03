/* story.js — narrative data for "The Warmth He Kept"
 * Pure data + pure helpers. No DOM, no canvas, no timers.
 * Beats follow Dan Harmon's Story Circle; reveal is metered 0..5.
 * The friend's name "Fen" must never appear before scene "find_pool".
 */
(function (TW) {
  var scenes = [
    // 1. YOU — comfort zone
    {
      id: "bog_dawn", beat: 1, revealLevel: 0, title: "the bog",
      env: "bog", light: 0.06, traverse: 1.0, cast: [], fx: { rain: 0, mono: 0 },
      lines: [
        { at: 0.16, text: "Cold morning. The sun hasn't decided yet.", who: "self" },
        { at: 0.50, text: "There is more log than a turtle needs.", who: "self" },
        { at: 0.84, text: "I take the warm end. Nobody argues.", who: "self" }
      ]
    },
    // 2. NEED — desire
    {
      id: "restless", beat: 2, revealLevel: 1, title: "",
      env: "bog", light: 0.10, traverse: 1.0, cast: [], fx: { rain: 0, mono: 0 },
      lines: [
        { at: 0.20, text: "There used to be more of us here.", who: "self" },
        { at: 0.52, text: "I don't count us anymore.", who: "self" },
        { at: 0.84, text: "The cold spot won't leave the log. So I do.", who: "self" }
      ]
    },
    // 3. GO — cross the threshold
    {
      id: "leave_bog", beat: 3, revealLevel: 1, title: "leaving",
      env: "wetland", light: 0.16, traverse: 1.15, cast: [], fx: { rain: 0, mono: 0 },
      lines: [
        { at: 0.28, text: "Over the lip of the bog. I've never had a reason to.", who: "self" },
        { at: 0.62, text: "For a second: two shells on a log. Sun between them.", who: "self" },
        { at: 0.88, text: "I don't look at that. I go.", who: "self" }
      ]
    },
    // 4. SEARCH — road of trials (frog)
    {
      id: "reeds_frog", beat: 4, revealLevel: 2, title: "the reeds",
      env: "wetland", light: 0.22, traverse: 1.1, cast: ["frog"], fx: { rain: 0, mono: 0 },
      lines: [
        { at: 0.18, text: "“A traveler! Nobody comes through here. Where to?”", who: "frog" },
        { at: 0.50, text: "Away, I don't say. I say, onward.", who: "self" },
        { at: 0.82, text: "“I'll go with you to the water. You look like you could use the company.”", who: "frog" }
      ]
    },
    // 4. SEARCH — the stream crossing
    {
      id: "stream", beat: 4, revealLevel: 2, title: "the crossing",
      env: "stream", light: 0.24, traverse: 1.4, cast: [], fx: { rain: 0, mono: 0 },
      lines: [
        { at: 0.16, text: "The current wants me sideways. Then down. Then under.", who: "self" },
        { at: 0.48, text: "Cold water like this closed over someone once. I was why it closed.", who: "self" },
        { at: 0.84, text: "Your warmth is the only thing crossing with me. He didn't have that.", who: "self" }
      ]
    },
    // 4. SEARCH — the heron (mirror)
    {
      id: "heron", beat: 4, revealLevel: 2, title: "",
      env: "wetland", light: 0.28, traverse: 1.0, cast: ["heron"], fx: { rain: 0, mono: 0 },
      lines: [
        { at: 0.20, text: "The heron stands in the shallows. Not fishing. Just standing.", who: "self" },
        { at: 0.52, text: "“You're carrying something,” she says. “It never gets lighter. You get stronger, or you go under.”", who: "heron" },
        { at: 0.84, text: "There was one warm place left on the log that morning. One.", who: "self" }
      ]
    },
    // 5. FIND — the still pool; full reveal, the name
    {
      id: "find_pool", beat: 5, revealLevel: 3, title: "still water",
      env: "pool", light: 0.30, traverse: 1.2, cast: [], fx: { rain: 0, mono: 0 },
      lines: [
        { at: 0.16, text: "The pool goes still. It shows me the face I couldn't outswim.", who: "self" },
        { at: 0.44, text: "The cold came early that year. One patch of sun left on the whole log.", who: "self" },
        { at: 0.68, text: "I bit down. I shoved him off the log. He went under and stayed.", who: "self" },
        { at: 0.90, text: "His name was Fen. I took the sun. I lived.", who: "fen" }
      ]
    },
    // 6. TAKE — the storm; lowest point
    {
      id: "storm", beat: 6, revealLevel: 3, title: "the storm",
      env: "storm", light: 0.12, traverse: 1.6, cast: [], fx: { rain: 1, mono: 0.85 },
      lines: [
        { at: 0.16, text: "The world goes to cold and current. Fine. Let it have me.", who: "self" },
        { at: 0.42, text: "I wanted the cold. I thought it was fair. Give me what I gave Fen.", who: "self" },
        { at: 0.70, text: "But you keep warming me. You won't let me go under the way I let him.", who: "self" },
        { at: 0.90, text: "So I don't go under. I hate that I'm glad.", who: "self" }
      ]
    },
    // 7. RETURN — dawn after, turning back
    {
      id: "return", beat: 7, revealLevel: 4, title: "after",
      env: "wetland", light: 0.42, traverse: 1.1, cast: ["heron"], fx: { rain: 0, mono: 0 },
      lines: [
        { at: 0.22, text: "Dawn. The rain spent itself in the night. The heron is where I left her.", who: "self" },
        { at: 0.56, text: "I can't give it back. That was never on offer.", who: "self" },
        { at: 0.86, text: "But I can carry it. I can turn around and carry it home.", who: "self" }
      ]
    },
    // 8. CHANGE — the log, full gold, forgiveness
    {
      id: "log_gold", beat: 8, revealLevel: 5, title: "the log",
      env: "log", light: 0.78, traverse: 1.2, cast: ["fen"], fx: { rain: 0, mono: 0 },
      lines: [
        { at: 0.18, text: "Home. The old log. The sun decided to come.", who: "self" },
        { at: 0.46, text: "I take the warm place. I haven't earned it. I take it and I live.", who: "self" },
        { at: 0.72, text: "The other place I leave open. On purpose. In the sun.", who: "self" },
        { at: 0.92, text: "For you, Fen. I'll keep basking. I'll keep your place.", who: "fen" }
      ]
    }
  ];

  function linesUpTo(sceneId, progress) {
    var s = null;
    for (var i = 0; i < scenes.length; i++) if (scenes[i].id === sceneId) { s = scenes[i]; break; }
    if (!s) return [];
    var out = [];
    for (var j = 0; j < s.lines.length; j++) if (s.lines[j].at <= progress) out.push(s.lines[j]);
    return out;
  }

  TW.STORY = {
    meta: {
      title: "The Warmth He Kept",
      subtitle: "a slow walk back to warm",
      unlockCode: "keepbasking"
    },
    scenes: scenes,
    linesUpTo: linesUpTo
  };
})(window.TW = window.TW || {});
