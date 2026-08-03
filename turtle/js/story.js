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
        { at: 0.18, text: "Cold morning. The sun hasn't decided to come.", who: "self" },
        { at: 0.52, text: "There is more log than a turtle needs.", who: "self" },
        { at: 0.84, text: "I keep the warm end. I always keep the warm end now.", who: "self" }
      ]
    },
    // 2. NEED — desire
    {
      id: "restless", beat: 2, revealLevel: 1, title: "",
      env: "bog", light: 0.10, traverse: 1.0, cast: [], fx: { rain: 0, mono: 0 },
      lines: [
        { at: 0.22, text: "There used to be more of us on this log.", who: "self" },
        { at: 0.58, text: "I don't count anymore. Counting is a way of looking.", who: "self" },
        { at: 0.86, text: "I can't stay where the cold spot is. I have to be away from it.", who: "self" }
      ]
    },
    // 3. GO — cross the threshold
    {
      id: "leave_bog", beat: 3, revealLevel: 1, title: "leaving",
      env: "wetland", light: 0.16, traverse: 1.15, cast: [], fx: { rain: 0, mono: 0 },
      lines: [
        { at: 0.30, text: "Over the lip of the world. I've never been over the lip.", who: "self" },
        { at: 0.66, text: "For a moment: two shells on a log, the sun laid down between them.", who: "self" },
        { at: 0.88, text: "I don't look at that. I go.", who: "self" }
      ]
    },
    // 4. SEARCH — road of trials (frog)
    {
      id: "reeds_frog", beat: 4, revealLevel: 2, title: "the reeds",
      env: "wetland", light: 0.22, traverse: 1.1, cast: ["frog"], fx: { rain: 0, mono: 0 },
      lines: [
        { at: 0.20, text: "“Oh! A traveler. Nobody travels. Where are you going?”", who: "frog" },
        { at: 0.50, text: "Away, I don't say. I say: onward.", who: "self" },
        { at: 0.80, text: "“Good a place as any. I'll take you to the water. You look like you could use the company.”", who: "frog" }
      ]
    },
    // 4. SEARCH — the stream crossing
    {
      id: "stream", beat: 4, revealLevel: 2, title: "the crossing",
      env: "stream", light: 0.24, traverse: 1.4, cast: [], fx: { rain: 0, mono: 0 },
      lines: [
        { at: 0.16, text: "The current wants to take me sideways, downward, under.", who: "self" },
        { at: 0.50, text: "Once, cold water like this closed over something I loved. I made it close.", who: "self" },
        { at: 0.86, text: "Keep me warm. Keep me going. Don't let me stop in the middle.", who: "self" }
      ]
    },
    // 4. SEARCH — the heron (mirror)
    {
      id: "heron", beat: 4, revealLevel: 2, title: "",
      env: "wetland", light: 0.28, traverse: 1.0, cast: ["heron"], fx: { rain: 0, mono: 0 },
      lines: [
        { at: 0.22, text: "The heron doesn't move. She has been standing in her loss so long she's part of it.", who: "self" },
        { at: 0.55, text: "“You're carrying something,” she says. “It gets no lighter. You get stronger, or you sink.”", who: "heron" },
        { at: 0.85, text: "There was one warm place left on the log. That's how it starts. One warm place.", who: "self" }
      ]
    },
    // 5. FIND — the still pool; full reveal, the name
    {
      id: "find_pool", beat: 5, revealLevel: 3, title: "still water",
      env: "pool", light: 0.30, traverse: 1.2, cast: [], fx: { rain: 0, mono: 0 },
      lines: [
        { at: 0.18, text: "The pool holds still enough to show me myself. I've been outrunning this face.", who: "self" },
        { at: 0.46, text: "The cold came early that year. One patch of sun on the whole log.", who: "self" },
        { at: 0.68, text: "I bit him. I shoved him off into the black water. His name was Fen.", who: "self" },
        { at: 0.90, text: "He was already cold. He didn't come up. I took the sun and I lived.", who: "fen" }
      ]
    },
    // 6. TAKE — the storm; lowest point
    {
      id: "storm", beat: 6, revealLevel: 3, title: "the storm",
      env: "storm", light: 0.12, traverse: 1.6, cast: [], fx: { rain: 1, mono: 0.85 },
      lines: [
        { at: 0.16, text: "The whole world turns to cold current. Fine. Let it.", who: "self" },
        { at: 0.44, text: "I wanted the cold. I thought it was fair. Give Fen's ending back to me.", who: "self" },
        { at: 0.72, text: "But you keep warming me. You won't let me go under the way I let him.", who: "self" },
        { at: 0.92, text: "So I don't go under. I hate that I'm glad. I keep going.", who: "self" }
      ]
    },
    // 7. RETURN — dawn after, turning back
    {
      id: "return", beat: 7, revealLevel: 4, title: "after",
      env: "wetland", light: 0.42, traverse: 1.1, cast: ["heron"], fx: { rain: 0, mono: 0 },
      lines: [
        { at: 0.24, text: "Dawn, and the rain spent. The heron is still there, still standing.", who: "self" },
        { at: 0.56, text: "I can't give it back. That was never on offer.", who: "self" },
        { at: 0.86, text: "But I can carry it. I can turn around and carry it home.", who: "self" }
      ]
    },
    // 8. CHANGE — the log, full gold, forgiveness
    {
      id: "log_gold", beat: 8, revealLevel: 5, title: "the log",
      env: "log", light: 0.78, traverse: 1.2, cast: ["fen"], fx: { rain: 0, mono: 0 },
      lines: [
        { at: 0.20, text: "Home. The old log. The sun has finally decided to come.", who: "self" },
        { at: 0.48, text: "I take the warm place. I've earned nothing, but I take it, and I live.", who: "self" },
        { at: 0.72, text: "And I leave the other place open. On purpose. In the sun.", who: "self" },
        { at: 0.92, text: "For you, Fen. I'll keep basking. I'll keep the place.", who: "fen" }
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
      subtitle: "a quiet story about grief and forgiveness",
      unlockCode: "keepbasking"
    },
    scenes: scenes,
    linesUpTo: linesUpTo
  };
})(window.TW = window.TW || {});
