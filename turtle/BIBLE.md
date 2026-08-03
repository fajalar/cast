# The Warmth He Kept — Creative Bible (internal)

Working title: **The Warmth He Kept** (fallback: *Basking*). Internal design
context for builders and critics. Not served (see `.assetsignore`).

An interactive narrative in the guise of a game. A turtle who has killed his
friend leaves his bog and journeys through the real wetland world. The player
taps/clicks to "tickle" — to give the turtle warmth — nudging him onward. The
truth of what he did, and how he feels about it, is a slow burn. Structured on
Dan Harmon's Story Circle. Real-world quality bar: **Firewatch** (restrained,
naturalistic writing; loss under warmth), **Life Is Strange** (melancholy,
consequence, relatable interiority), **Florence** (wordless emotional beats,
mechanic-as-metaphor, tactile minimalist art).

---

## The premise, grounded in real turtle behavior

Turtles are ectotherms. **Basking is not leisure — it is survival.** Painted
turtles haul out onto logs to raise body temperature enough to digest, fight
infection, and stay alive; without it they weaken. Good basking spots are
scarce, and turtles **compete, jostle, bite, and shove each other off logs**
for the warm places in the sun. Cold water is dangerous to a chilled turtle: a
cold-stunned turtle goes torpid, cannot right itself, and can drown.

**What he did.** As the season turned and the first hard cold came, there was
one patch of sun left on the old log in the bog. Two turtles, one warm place.
Driven by the oldest instinct — *get warm or die* — he bit and shoved his
friend off the log into the black cold water. His friend, already chilled, went
under and did not come back up. He got the sun. He lived. For a patch of sun.

This is the engine of the whole piece: **warmth is the thing he took, and
warmth is the thing the player gives.** Every tap is the warmth he denied his
friend. He is receiving from the player the exact mercy he withheld.

The friend has a name, revealed only at the reveal: **Fen.**

The turtle (the player's turtle) is unnamed — "you," "he." A **painted
turtle**: dark domed shell with red-orange marginal scutes, yellow-striped
skin. Fen was a painted turtle too; in memory his shell catches the light.

---

## Emotional arc → palette

The world's ambient light is the emotion. It lerps on a single axis:

`COLD (guilt/grief)  →  GOLD (forgiveness/warmth)`

- **COLD** `[74,107,122]` steel blue-green — grief, the deep bog, the cold water.
- **GOLD** `[233,184,99]` low sun — forgiveness, the warmth returning.

The **story beat** sets the baseline light. The **player's tickling** raises a
transient local warmth (a gold bloom around the turtle) that also nudges the
baseline up a hair — the player is literally warming the world by degrees. At
the lowest point (the storm) the world is nearly monochrome cold; at the end it
is full low-gold sun on water.

### Bog-world palette tokens (own look — not Spell Meditation's)

| Token | Value | Role |
|---|---|---|
| `--mire` | `#0B1210` | deepest bog water / ground, page bg |
| `--silt` | `#16221B` | murky mid-ground |
| `--reed` | `#3C523F` | sedge/reed green, mid vegetation |
| `--reed-lit`| `#5E7A5A` | reeds catching light |
| `--cold` | `#4A6B7A` | the guilt blue — cold water, overcast |
| `--slate` | `#8AA0A6` | cold pale sky |
| `--pale` | `#E8E4D5` | bone/reed-light — primary text, the shell highlight |
| `--dim` | `rgba(232,228,213,0.44)` | secondary text, prompts |
| `--faint` | `rgba(232,228,213,0.15)` | wordmark, hairlines |
| `--amber` | `#C6853F` | first warmth creeping in |
| `--gold` | `#E9B863` | forgiveness sun |
| `--warm` | `#FFE8B0` | the warmth bloom under the player's touch |
| `--blood` | `#B24A38` | the turtle's marginal scutes; used sparingly for the wound of memory |

---

## The player's action — "tickle" / give warmth

Tap or click on or near the turtle. Each touch:

- emits a soft warm ripple at the point of contact,
- adds to a short-lived **warmth** value that blooms gold around him,
- nudges him to take a step / continue the current scene's small traversal,
- feeds the baseline light up by a hair (permanent, tiny).

It is gentle and forgiving — there is no failure, no mistap, no rush. Sustained
encouragement carries him across the scene's obstacle (the reeds part, the
stream is crossed, the storm is endured). If the player stops, he slows and
waits — patient, the way grief waits. The mechanic **is** the theme: you cannot
force him, you can only keep giving warmth until he is ready to move.

---

## The daily 30-second gate (and why)

You get **30 seconds of play per real day.** When it runs out, the screen
settles and tells you to come back tomorrow. This is not a monetization gate —
it is the theme made structural: **grief takes the time it takes; you cannot
rush a healing, you can only return to it, a little each day.** A daily player
lives the turtle's journey over ~2 weeks of small returns.

- Progress is saved at the nearest natural beat boundary when time runs out.
- The gate screen is calm and in-world (a still bog at rest), never punitive.
- **Unlock passphrase** `keepbasking` — typed on the title screen (or the gate
  screen) — enables **free play**: the 30s/day limit is lifted and the whole
  arc can be played straight through (~8–12 min). For Matto's testing and for
  anyone who wants the unbroken experience. Also accepts `?free=keepbasking`.

---

## Dan Harmon's Story Circle → 8 beats → scenes

The turtle crosses the circle: down into the unconscious (the truth, the water,
the guilt), then back up, changed. The reveal is metered across the descent.

### 1. YOU — comfort zone  *(scene: `bog_dawn`)*
The bog at cold dawn. The turtle alone on the old log, going through a numb
routine — basking where there is no warmth left to have. Something is wrong and
unsaid. There is an empty place on the log beside him that the camera lingers
on. First tickles teach the mechanic: the player's warmth is the only warmth
here. *Reveal level: 0 — only absence. "There is more log than a turtle needs."*

### 2. NEED — desire  *(scene: `restless`)*
He can't stay. The log holds the cold spot he won't look at. A restlessness —
he needs to be anywhere the memory isn't; he needs something he can't name
(it's forgiveness, but he'd call it "away"). *Reveal: 1 — "There used to be
more of us here. I don't count anymore."*

### 3. GO — cross the threshold  *(scene: `leave_bog`)*
He goes over the lip of the bog into the wider wetland — the first real
traversal, the player warming him across the muddy rise out. The known world
ends. *Reveal: 1 — a flash he suppresses: two shells on a log, sun between them.*

### 4. SEARCH — the road of trials  *(scenes: `reeds_frog`, `stream`, `heron`)*
The wetland. He meets **the Frog** (present-tense, talkative, kind — the
Firewatch-warmth voice that doesn't know his secret and treats him as worth
company). He faces **the Stream** — a real crossing, current pushing, the
player's sustained warmth carrying him over. He meets **the Heron** (still,
patient, watches everything, has known loss — a mirror). The memory surfaces in
fragments he can't stop now. *Reveal: 2 — the log, the cold snap, "there was one
warm place left." Fen's shape, not yet his name.*

### 5. FIND — the thing he came for  *(scene: `find_pool`)*
A still pool that mirrors him back. Here the truth fully lands — he stops
running from it and says it plainly. The friend gets his **name: Fen.** "I put
him in the cold. I took the sun." This is what he "found": not absolution — the
unflinching fact. *Reveal: 3 — full disclosure.*

### 6. TAKE — pay the price  *(scene: `storm`)*
The storm. The world goes to near-monochrome cold, rain, the current of the
whole world against him. Self-recrimination at its peak — the temptation to
stop, to let the cold take him, to give Fen's ending back to himself as
penance. The player's warmth is all that keeps him moving; this is the darkest,
hardest traversal, and the tickling here reads as *someone refusing to let him
go under the way Fen did.* *Reveal: 3 — "I wanted the cold. I thought it was
fair." Lowest point.*

### 7. RETURN — back toward the familiar  *(scene: `return`)*
Dawn after the storm. He turns back — toward the bog, the log, the cold spot.
Not to escape now, but to face it. The Heron or Frog reappears briefly; he is
carrying the truth instead of fleeing it. First real amber in the light.
*Reveal: 4 — integration. "I can't give it back. I can carry it."*

### 8. CHANGE — master of both worlds  *(scene: `log_gold`)*
He returns to the old log in full low-gold sun. He takes the warm place — and
this time he leaves the other place open, on purpose, for the one who isn't
there. He forgives himself without pretending it didn't happen. The player's
final warmth blooms into a full sunrise on the water. *Reveal: 5 — forgiveness.
"For you, Fen. I'll keep basking. I'll keep the place."*

Then a quiet close card. If daily-gated, the player has arrived here over many
returns — the patience of the gate is itself the healing.

---

## Voice & writing rules

- **Sparse.** Florence-few words. Most beats carry on image and motion; text is
  a line or two, surfacing at the right moment, never a wall.
- **Naturalistic, restrained** (Firewatch). Subtext over statement. He
  understates the worst things. No melodrama, no purple grief.
- **First person, present, quiet.** The turtle's interior, not narration at him.
- **The reveal is metered** — never say the whole truth early; let absence,
  fragments, then the plain fact arrive on the schedule above.
- **No cutesy anthropomorphism.** These are animals with animal logic; the
  grief is human-legible but the world is a real wetland.
- **Minimize em-dashes** in final copy (house rule); rare and intentional only.
- Other animals speak simply and are **not** in on his secret — their ordinary
  kindness is what makes it bearable and what makes it hurt.

---

## What "better than the reference" means (for critics)

- vs **Florence:** more emotional truth per tap; the mechanic must *mean* more
  (warmth-as-atonement) than Florence's mechanics mean, and the art must read as
  intentional and tactile, not merely simple.
- vs **Firewatch:** the writing must carry more subtext with fewer words, and
  the loss must land without a single line of exposition dump.
- vs **Life Is Strange:** the sense of irreversible consequence and quiet
  interiority must be sharper, without LiS's dialogue-tree bloat.

A part passes only if it beats its reference on that reference's own strongest
axis. Otherwise: name the single largest specific gap and return it.
