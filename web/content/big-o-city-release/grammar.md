# The Memory Room Grammar — v2.19

The encoding standard for every problem memory room. A room is a **realistic, walkable,
human-scale interior** that silently tells you _how the problem is solved_. A learner who
mentally walks through the room recovers the big ideas of the implementation — BFS here,
a DP table there, a hash map on the wall — without a single written word.

**A memory room exists so a student can look at it and infer the code** — the core
implementation idea they already know how to write. Every cue maps to exactly one
implementation idea; a picture that cannot be turned back into code is decoration and
fails. Rooms _stick_ because of **human body language and facial emotion**: the
algorithm's state — success, failure, comparison, invalidity, yielding, remembering — is
carried by what people's bodies and faces are doing, never by symbols.

For each event pictured in a new or revised room, show its side effect when the
reference solution or worked trace supports one. Show the actual resulting state;
never invent a second outcome, a harmed person, or a happy/sad contrast to fill space
(§1.8).

This document is the contract between the problem, the room author (human or model), and
the image pipeline. If a room can't be produced by following this grammar, either the room
is wrong or the grammar needs a versioned amendment — never a silent exception.

Four layers make a room's meaning, and the document is organised around them:

- **Owners** (§3.1) — the four non-human characters who are bound to a technique and must
  appear when it fires: Badger, Gigabyte, Buffer, Mr. Null.
- **Beacons** (§3.2) — owner-free scene or body archetypes with one stable meaning each,
  performed by any human from the free cast or built into the room.
- **Modifiers** (§3.3) — natural cues for the small implementation moves (sorting, counting,
  visited, partitioning, reversal, accumulation, duplicates) that ride under a larger idea.
- **Inference cues** (§3.7) — a visible relationship whose consequence takes one or two
  short mental steps: elapsed work, saved and shared results, deferred work, object
  identity, state restoration, bounded resources, validity, ordering and coordination.
  They support the solution only when its reference code actually uses that relationship.

The **free cast** (§3.4) — the nine humans — owns nothing. They are cast into rooms for
emotion, physical fit, and variety, and their faces are how state becomes memory (§8a).

**Authoring route for the next room.** Verify the problem statement, exact input and
target, index convention, designated reference code, complexity, existing approved
plates, and character sheets first. Apply the prime rules (§1); select only cues that
the reference actually fires (§§3–6); choose the rug and verified danger (§§7–7a),
one turn and its faces (§§8–8a), and a trap only for a canonical wrong turn (§8b).
Compose a walkable, legible scene with at least five distinct, subordinate textures (§9), emit the
room spec (§10), assemble the prompt (§12), and pass the QA and recall tests (§§13, 15).
The spec is the handoff, not an image prompt improvised from an older plate. Keep a new
image as a local candidate until its visual and semantic review is approved (§12).

---

## 1. Prime Rules

These outrank everything below.

1. **Walkable.** Every room is a believable interior a person could step into: a floor, a
   light source, a door or window, furniture at human scale. No abstract voids, no floating
   UI, no diagram-on-a-wall pretending to be a room (§3.7 permits one unframed
   earlier-life photograph only as the `aged-wait` comparison).
   The learner must be able to
   imagine _entering_ and _crossing_ it.
2. **One idea per glance.** The first thing the eye lands on (the **Anchor**, §3–4 — an
   owner or a beacon, frozen mid-move) must name the core technique in under 3 seconds.
   Everything else is discovered on the second and third look.
3. **No language.** Rooms are read worldwide. Zero sentences, zero labels, zero signage.
   The full allowed glyph list: numerals (`0–9`), single letters on tiles/blocks,
   arithmetic symbols (`+ − × = <`), and pictographic arrowheads. Characters' canonical
   costume text (Buffer's "BUFFERING…" cap, Bruno's "UNO" tee, Tya's "T") is costume, not
   caption — and **costume text must never carry room meaning**; a room whose idea leans
   on reading a costume fails QA. Nor does a human's _identity_ carry meaning: which cast
   member performs a beacon is a casting choice (§3.4), never a cue.
4. **Universal objects only.** Furniture and props must be recognizable by a 10-year-old
   on any continent: shelves, jars, chains, rugs, stairs, windows, keys, tiles, coins,
   plates, lamps, baskets, doors. Nothing tied to one country's sport, holiday, religion,
   brand, or era (no phonebooks, no diner gadgets). Physics and bodies must do the
   explaining, not local knowledge.
5. **Story beats decoration.** A body _doing the algorithm's move_ — and a face carrying
   the algorithm's state — is worth ten symbolic props. Freeze the room mid-action, like a
   film still.
6. **Calm density.** At most **7 salient elements**, counted precisely: every character
   (owners and cast humans), Mr. Null when present, every staged data group, the nested
   structure furniture, the oddity, the rug, the environmental danger as one whole-room element, and the trap door
   when present (§8b) all count. Destiny and the recessed trap clue are inseparable from
   the trap door: the grouped side vignette costs one element, and he does not take a cast
   slot. **Cast versus canonical people-as-data:** a
   height-ordered lineup (§6) is **one staged DATA group of 2–3 distinct canonical
   humans**, not additional character slots; a main human's smaller matching minions
   (§3.2) — **at most 3 visible, one
   generation, smaller copies of the same human** — are part of that human's character
   slot and together cost one extra element as a group. At most **3 characters** — owners
   and cast humans, a beacon-free witness (§3.4) included (co-anchors count as 2; Mr. Null
   is a marker: he costs an element but not a character slot; the §3.7 carrier dog costs
   one character and element, and the age photograph costs one element; §4's fired-rule overflow may
   force a 4th, and only then may the element count reach **8** — the overflow body stays
   small at the edge). A memory room is a quiet room with a few unforgettable things, not
   a seek-and-find poster.
7. **Inferable.** Every cue maps to **one implementation idea** — the owner names the
   traversal, the beacon names the technique, the modifier names the helper step, the
   oddity names the turn, a §3.7 relationship names its stated consequence — and a
   reviewer who knows the idea must be able to **write the
   code from the picture** (§13 inference test). Nothing else in the room may claim a
   meaning: no prop, color, or gesture is a second vocabulary. If a cue cannot be turned
   back into code, cut it. The event effects in rule 8 show verified resulting states;
   they do not name a second algorithm.
8. **Event-specific effect.** For each event staged in a new or revised room, check the
   designated reference solution or worked trace for an observable side effect. When
   one exists, show the actual resulting state beside the action, reusing the people and
   props already in the scene where possible. When no useful side effect exists, add
   none. One supported effect is enough: never force a beneficial/harmful pair, a second
   person, or generic happy/sad expressions. A wrong or omitted move may appear only as
   a clearly separated, supported counterfactual; never portray it as the correct
   solution's output. Record each depicted event, evidence, and effect in the spec (§10).
   Keep the target, full input, answer, index convention, anchor, and oddity legible;
   count any added body or prop under rule 6 (§13 event-effect test).

---

## 2. The Room Sentence

Every room is one sentence in a fixed grammar:

```
ROOM := SETTING(structure) + ANCHOR(owner | beacon) ! ACTION
        [+ SUPPORT ×0–2] [+ MODIFIER ×0–2] [+ INFERENCE ×0–1] + DATA(props)
        [+ EFFECTS(verified side effects of depicted events)] + TINT(difficulty)
        + ODDITY(the turn) + TONE(register) + DANGER(verified runtime bound)
        [+ NULL(the invalid choice)] [+ TRAP(the wrong turn)]
```

| Slot         | Encodes                                                                                                                                      | Budget                                                        |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| **SETTING**  | The invariant-carrying data structure, as built-in furniture (§5)                                                                            | 1 room type                                                   |
| **ANCHOR**   | The core solving technique — its **owner** (§3.1) or its **beacon** (§3.2), frozen mid-move; a performed beacon is performed by a cast human | 1 (or a co-anchor pair, §4)                                   |
| **ACTION**   | The algorithm's key move — the one verb of the room (§3, freeze rule §9)                                                                     | exactly 1 verb                                                |
| **SUPPORT**  | Secondary techniques in the same solution — their owners or beacons, smaller, feeding the anchor                                             | 0–2 characters                                                |
| **MODIFIER** | Helper steps (sorting, counting, visited, partition, reversal, running total, duplicates) as natural cues (§3.3)                             | 0–2, riding on the data or setting; never a second vocabulary |
| **INFERENCE** | A §3.7 relationship and its single supported consequence | 0–1; explicit evidence and density cost, subordinate to the anchor |
| **DATA**     | The problem's input/target, staged as physical objects or canonical people-as-data (§6)                                                     | 1 staged group (2 only if the values are the insight)         |
| **EFFECTS** | The actual resulting state of each depicted event that has a supported side effect (§1.8) | 0–1 per relevant event; reuse existing props, count additions under §1.6 |
| **TINT**     | Difficulty — **the rug's border stripes** (§7)                                                                                                | exactly 1 striped rug                                         |
| **ODDITY**   | The solution's turning point, entangled with the anchor (§8)                                                                                 | exactly 1                                                     |
| **TONE**     | The scene's emotional register — key light, air, body language (§8a)                                                                         | exactly 1 of 5, at a stated intensity                         |
| **DANGER**   | Verified time-complexity bound — the room's environmental hazard (§7a)                                                                            | exactly 1 graded room state                                   |
| **NULL**     | The invalid placement — Mr. Null through a doorway (§3.1)                                                                                    | 0–1, a marker, never focal                                    |
| **TRAP**     | The canonical wrong approach — the boarded door (§8b)                                                                                        | 0–1, rare                                                     |

**CAST note.** _Who_ performs a beacon — which of the nine free humans stands in the
window frame, wears the big head, carries the lamp — is a **casting choice** (§3.4: cast
for emotion, physical fit, and variety), recorded in the spec's `cast:` and `performer:`
fields and never itself a cue. Owners (Badger, Gigabyte, Buffer, Mr. Null) perform
themselves (`performer: none`). A human cast purely to carry the reaction is the
beacon-free **witness** (§3.4 rule 6), recorded in `witness:` — a character, counted as
one.

The intended first read is **door → anchor → data → oddity**: _what technique → on what
structure → with what twist._ (The rug is deliberately not on this path — it's a
later discovery, §7.)

Some techniques additionally carry a **mandated analogy** (§5a) that fixes their setting
and the words used about them; beacons are binding in the same way — a big head means
memoization in every room, every caption, every narration. Every room also has an address
on a walk (§5b) and a recall probe (§15) — the sentence makes a room; those two make it a
memory.

**Multi-phase solutions** (sort _then_ search; build _then_ pop) stage as **depth
stations**: the earlier phase near the door, the final phase deepest in the room, at the
light source, with a hand-off prop physically connecting them (the sorted boxes feeding
the family table). Depth, not left/right — rooms must survive mirroring (§9), except the
Sorting collection's binding height-lineup direction: shortest at screen-right, rising
toward screen-left.

---

## 3. Owners, Beacons & the Free Cast

Owners, beacons and modifiers carry technique meaning; inference cues add a bounded
relationship under those techniques:

- **Owners** (§3.1) — the four non-human characters. Each owns one technique. When the
  reference solution uses it, the owner MUST be in the scene — never dropped, only demoted
  to support (§4).
- **Beacons** (§3.2) — owner-free scene and body archetypes with **one stable meaning**
  each. A beacon is either built into the room (furniture) or **performed by any human**.
  A beacon that fires is, like an owner, never dropped.
- **Modifiers** (§3.3) — natural cues for helper steps, subordinate to whatever larger
  algorithm they serve.
- **Inference cues** (§3.7) — relationships with visible evidence for one or two inference
  steps. They never fire an owner rule, replace an anchor, or silently change a beacon's
  meaning.

**Humans own nothing.** Prof. Quest, H, Ness, Tya, Leo, Ben, Link, Bruno, and Dex are a
**free repertory** (§3.4): any of them may appear in any room when that is good for the
room — emotional fit, physical fit, variety, chemistry. No technique is tied to a human,
and a human's presence certifies nothing.

**One beacon per technique per room; beacons never mix their props.** Every beacon has an
exclusive prop signature; two techniques in one solution mean two beacons (or an owner and
a beacon), each complete and separate — the big head never carries the shuffled deck.
Where the solution genuinely uses both, the second is support (§4), smaller, feeding the
anchor.

### 3.1 Owners — the four non-human characters

Each row is binding presence: when the reference solution uses the technique, the owner is
in the scene. Their fixed faces are in §8a(b); their combos and bans are in §3.5.

| Owner           | Owns — fires when the reference solution…                                                                                                                                                                                        | Recognize at a glance                                                                                                                                                                                                                                                                                                                                                                                                           | Signature verb — what they are _always_ doing                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Prop kit                                                                                                                                                                                                                         | What the student infers                                                                                                                                                                                                                   |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **BADGER** 🦡   | **Depth-first search** — walks a structure (cells, edges, children) by going deeply through one path or tunnel before trying another. **Badger inside a maze = DFS with recursive backtracking.** _BADGER ⇒ DFS_                 | Miner badger: headlamp helmet, overalls, pickaxe (paste block §3.6)                                                                                                                                                                                                                                                                                                                                                             | Tunneling **one branch to the bottom** before climbing back — the current tunnel deepest, an abandoned side tunnel behind him with a chalk X at its mouth, untouched branches ahead still dark. **In a maze he digs a hand-deep trench along the tiles he has walked** — the trench is his path — the pickaxe mid-swing into the floor of the next open cell, dead-end trenches behind him ending at a chalk X on the panel, untouched corridors ahead smooth-floored. **Over a decision tree** (enumeration with no failing branch — subsets, permutations, combinations; §4.2) he tunnels a _branching_ tunnel, never a maze: a basket of the gathered items sits on the floor, unheld, at each finished tunnel end, the tunnel he is in still open ahead                                                                                                                                                                                                                | Pickaxe, headlamp, deep tunnel mouth, chalk X on dead ends (the X is his alone — §3.3); the hand-deep trench in a maze; the partition maze (§5) over a grid or graph; floor baskets at finished tunnel ends over a decision tree | `dfs(node)`: visit, recurse into one neighbour fully, return, try the next; in a maze the recursion _is_ the backtracking — mark, descend, unmark on the way out; over a decision tree — choose, recurse, unchoose, collect at every leaf |
| **GIGABYTE** 🦖 | **Breadth-first search** — visits a structure ring by ring: distance layers, multi-source wavefronts, level order, hand-offs. **Gigabyte + maze = BFS.** _GIGABYTE ⇒ BFS_                                                        | Chubby teal lizard, purple spines, green glowing belly plate with a faint falling-dot pattern — no glyphs, no static, a soft self-glow that casts no light (§9; paste block §3.6)                                                                                                                                                                                                                                               | **Jumping to make physical concentric ground ripples** — he has just landed; inner rings already passed (visited, consumed), the current ring mid-lift, outer rings untouched. Several ripple centres meeting = multi-source; a ring visibly passing its push to the next = the hand-off. **In a maze the rings flow along the corridors and stop at walls**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Raised concentric rings frozen in the floor (wood, stone, tile), several centres when multi-source; the partition maze (§5)                                                                                                      | A queue processed level by level; distance = ring number; multi-source = seed the queue with every start; the frontier hands off to the next layer                                                                                        |
| **BUFFER** 🐢   | **Strings** — essential in every string problem; string matching is his second verb with the same meaning. **Two Buffers = compare two strings; two Buffers at opposite ends of one rail = palindrome check**                    | Green tortoise, round glasses, gray "BUFFERING…" cap                                                                                                                                                                                                                                                                                                                                                                            | Slowly carrying / laying **letter tiles** one at a time, unbothered, a trail of tile footprints behind. _Matching:_ a **short second rail** (the pattern) held under the long rail and slid along it — on a mismatch he slides the short rail forward by its own repeated head, never back to the start                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Letter tiles on a rail, tile footprints; the short pattern rail under the long text rail                                                                                                                                         | Iterate the characters; compare two strings position by position; from both ends inward = palindrome; the pattern-rail shove = the failure function in one move                                                                           |
| **MR. NULL**    | **Invalidity** — a placement or choice that breaks a **positional** constraint (attack lines and other line checks — row, column, diagonal, adjacency; non-positional checks stay with the human's recoil alone, §14 decision 3) | The series villain NULL: mute, kid-sized hole of TV static, blank white missing-pixel eyes; whatever it touches forgets itself. **Rendered as** a child-sized, child-shaped **flat cut-out silhouette** standing upright — hard-edged, zero shading, filled edge to edge with coarse high-contrast black-and-white static, two small blank white square eyes, no mouth, no hand detail, no shadow of his own (paste block §3.6) | Standing perfectly still, **visible through a row, column, or diagonal doorway** from the candidate placement — a real door frame set on the attack line: in a wall, or free-standing on the floor for a diagonal, and then **built, not magical** — a jamb bolted to the tiles with a threshold and a hinged door swung open, so the only strange thing about it is who stands in it. **Sightline staging (binding):** the candidate tile, the doorway and Mr. Null lie on one straight floor line visibly continuous from the camera — the tiles along that row, column, or diagonal between candidate and doorway are the drained, patternless ones, so the line reads from any angle; the candidate sits in the near third of the plate and the doorway in the far third, the line running _away_ from the camera, never across it; a plain pale wall behind him. Seen along that line, Mr. Null fills the frame: _this choice is invalid_. He does nothing else, ever | The doorway on the line; nothing else — his body is the prop                                                                                                                                                                     | The constraint check fails along that line — `if not valid(choice): continue`; the attacked square, the violated constraint, the choice the loop skips                                                                                    |

Owners are certificates: **Gigabyte in a room means BFS is in the solution; Badger means
DFS; Buffer means strings; Mr. Null means a choice in frame is invalid.** They never appear
off-technique, and no human presence certifies anything (§3.4). **Mr. Null is a marker,
never an anchor** — his rules are in §3.5 and §13 (Null law).

### 3.2 The Beacon Lexicon — owner-free archetypes, one stable meaning each

Every row is binding: the meaning never drifts, the props never mix. A performed beacon
is performed by any human; a furniture beacon stands in the room. Each row gives the
beacon, its stable meaning, **what the student infers** (the implementation idea in one
clause), the **working face and body recipe** the performer holds — mechanical
(brow / lids / mouth / head / weight / hands), never an emotion noun alone (§8a) — and the
**confusable-with guard**: the one detail that keeps the beacon apart from its false
friends, binding in frame (§13 Beacon law). Every beacon must read at thumbnail, in
grayscale, and in profile (§9); its thumbnail class is listed after the tables and its
paste block for the prompt is in §3.6.

**Paradigm family** — the shape of the whole solution.

| Beacon (`id`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Stable meaning                                                                           | What the student infers                                                                                                                               | Working face & body recipe (performer)                                                                                                                                                                                                                                                                                                                                                                                                                                    | Confusable with → the guard (binding)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **DP direction proportions** `big-head` — choose exactly one mutually exclusive silhouette from the algorithm. **Top-down memoization:** only the mind/head is enlarged in both axes: the cranium is at least 1.5 times canonical width and 1.3 times canonical crown-to-chin height (hair alone never counts), with head height at least three times chin-to-sole body height (3:1). The head occupies at least 75% of the visible figure above a pencil-thin body reduced to about 50% of canonical height and thickness; keep that small body visible. **Bottom-up tabulation:** the face/head and chest/upper torso are reduced to about 50% of canonical scale, while the waist-to-sole lower body is exactly three times the waist-to-crown upper part (3:1), occupies about 75% of the figure, and is unmistakably larger. Hands and feet stay canon-sized; face, hair and costume identity stay canonical; the chosen ratio must remain obvious at 200 px, in grayscale and in profile | Dynamic-programming direction: enlarged mind/head = top-down memo lookup; enlarged lower body = bottom-up construction from base cases | Top-down: check `memo[state]` before recursing. Bottom-up: initialize the base state, then build `dp[i]`, `dp[r][c]`, or rolled `prev`/`curr` state from already completed lower/earlier answers | **Top-down:** calm "already know it": brows level, lids half-lowered, small closed smile, head tilted toward the cached answer, one finger already resting on it. **Bottom-up:** calm upward build: brows level, mouth closed, gaze on the next state, one foot planted at the base/earlier state, one hand indicating a completed lower/earlier answer and the other placing the next answer | → `minions`: neither state is a uniformly half-height copy; a second performer copy is allowed only for the scoped array-dimension rule (§3.4), at full size with the same silhouette. → the chibi canon: top-down must have the wide-and-tall head with at least a 3:1 head-to-body ratio and bottom-up must have the exact 3:1 waist-down-to-waist-up ratio with the face/chest visibly halved; normal proportions, a 1:1 or 2:1 ratio, or combining both distortions on one body are invalid. → `tile-march`: a value built from earlier solved cells uses the bottom-up silhouette, not the march. → `rolled-sheet`: the same bottom-up body rule applies, while the clipboard and torn pages distinguish rolled state from a retained table |
| **Rolled sheet** `rolled-sheet` — **no-table bottom-up sub-cue of `big-head`:** the performer wears the bottom-heavy 3:1 waist-down silhouette, with face/head and chest about half canonical scale, while holding one loose sheet on a clipboard as large as the compact upper torso (§9 scale-up); every earlier page is torn out and dropped in a bin at the performer's boot; the sheet carries only two marks — two small numerals or two tally groups, one above the other — nothing else written, and the torn pages show no writing; never a retained 1-D or 2-D table in frame | Rolled-state bottom-up DP: only live recurrence values in `O(1)` auxiliary space | keep only the live recurrence scalars, such as `prev` and `curr`; compute the next value from completed earlier values before overwriting them | Calm upward build; clipboard tilted toward the work, one foot grounded at the earliest state, the free hand dropping a torn page into the bin **without looking**; the compact head never turns to the bin | → `big-head` with a retained table: no table, grid, or row of answers anywhere in frame — the bottom-heavy body carries bottom-up direction and the bin of torn pages is the no-table tell. A rolling row whose width grows with input still costs `O(k)` space, not this constant-state cue |
| **Greedy grab** `greedy-grab` — a person taking the best visible item _now_ from a graded **row of objects** (largest, or frontmost), that item already in hand, a gap left where it stood, the rest untouched — the gradient visible by size or position (or a sorted collection from §3.3)                                                                                                                                                                                                                                                                                                                                            | Greedy choice: the locally best pick every step, never revisited                         | order by the key (size, position, a sorted collection from §3.3), take the best, move on — no lookback                                                | Decisive grab: brows high and relaxed, eyes on the item in hand (not the row), open grin, chest out, weight rocked onto the front foot, the grabbing hand closed, the other hand already reaching for the next                                                                                                                                                                                                                                                            | → the sorting modifier: the grab leaves a visible gap in the graded row; a sorted run alone has no gap and no hand on it. → `shelf-rank`: greedy is a horizontal row of objects with a gap and no bin; the heap is a vertical shelf with a bin or output row and no gap (the slot refills). → `minion-basket`: one closed hand on one item; the basket is held out in both hands                                                                                                                                                                                                   |
| **Minions** `minions` — a main human with smaller matching copies of themselves — **at most 3 visible smaller copies of the same human**, one generation, same costume colours, same hair, same beard or glasses, **each minion the main human shrunk uniformly, the top of its head at the main human's waist**, standing on the floor, never overlapping the main human's silhouette, each busy on its own part of the same job; **only one minion at a time shows its face** — a working minion is seen from behind or head down                                                                                                     | Divide and conquer: subproblems return partial results                                   | split the input, recurse on the halves, combine on the way back (merge sort, quick sort, D&C maxima)                                                  | Main human — receiving combiner: brows lifted, lips parted, chin level, **arms out at waist height, palms up, ready to combine**, weight centred; at the merge instant (two fronts in hand) the _two-fronts comparison_ (§8a vocabulary) is the working face instead — spec notes "appraisal instant". Minions: heads down, brows level, lips pressed, eyes on their own half, hands busy — the main human's _features_ at small scale, never the main human's expression | → `big-head`: minions keep canon head-to-body proportion at half height; a minion never wears a big head, long arms, or any other body beacon. → `family-table`: the D&C table is one continuous table; the family table is two visibly different tables butted with a seam. → the cast: a minion is never a second cast member — the main human shrunk, nothing else                                                                                                                                                                                                              |
| **Laughing minion with a basket** `minion-basket` — a matching minion returning laughing with a basket or concrete result, **the basket held out in both hands at arm's length**                                                                                                                                                                                                                                                                                                                                                                                                                                                        | A subproblem has succeeded and is returning a value for combination                      | `return combine(left, right)` — the recursive call came back holding something                                                                        | Success: brows up, eyes crescent, mouth open wide in a laugh, chin up, basket held out at arm's length in both hands, weight forward on the front foot                                                                                                                                                                                                                                                                                                                    | → `greedy-grab`: two hands on a held-out basket versus one closed hand and a gap in a row. → the accumulation vessel (§3.3): a basket in frame is always a result that came back or was collected (held out here; on the floor at Badger's finished tunnel ends, §3.1) — never a running total                                                                                                                                                                                                                                                                                     |
| **Sad empty-handed return** `sad-return` — a character returning sadly, empty-handed, from a road or branch, walking back along their own footprints — a straight out-and-back pair of tracks, the body coming back                                                                                                                                                                                                                                                                                                                                                                                                                     | A failed recursive branch: undo the latest choice and backtrack                          | the call returned false — `path.pop()` / restore the state, try the next candidate                                                                    | Failure: brows drawn in and up at the centre, lids heavy, mouth flat, head down, shoulders dropped, both palms turned out and empty, weight back on the heels, walking, facing back the way they came — never a half-turn, never standing still                                                                                                                                                                                                                           | → `looping-footprints` / `two-walkers`: a straight out-and-back pair of tracks with a body coming back; looping is a closed ring of prints with a body stopped on it. → the visited modifier: visited prints have no body walking them back. → the reversal modifier: one figure walking back is the sad return; a reversed row is a whole row turned about, standing still, no footprints. → `null-doorway`: the returner never stands at the candidate tile — when both appear, a second human at the candidate carries the recoil (§3.5)                                        |
| **Barrier before the walk** `barrier` — a road or branch closed with a physical barrier — a **striped bar or sawhorse** across its mouth at floor level (never a chain: chains are lists; never boards: boards are the trap door, §8b) — before anyone has walked it; always at a fork with at least one open sibling branch beside it, inside the structure, never on the entry wall; the ground beyond unmarked and dark                                                                                                                                                                                                              | Pruning / branch-and-bound: cut the branch before descending                             | `if bound >= best: continue` — the test runs _before_ the recursive call; the subtree is never visited                                                | Firm refusal (cut before entering): brows level, mouth closed and firm, chin down, **one hand lowering the bar while the body already turns away**, gaze past the barrier to the next open branch; no footprints beyond the bar                                                                                                                                                                                                                                           | → the trap door (§8b): a striped bar or sawhorse at floor level across a branch mouth, never door-sized, never boarded; the trap door is boarded, dust-coloured, on the flanking entry wall. → `null-doorway`: Mr. Null stands in an _open_ doorway on the attack line; nothing bars it. → `re-link`: no chain anywhere near a barrier                                                                                                                                                                                                                                             |
| **Gear nest** `gear-nest` — mechanical gears visible inside a real functioning clock, lift, press, or machine, each wheel driving one or two visibly smaller identical ones — the count is the number of recursive calls per frame (§3a) — the smallest stamped `1`; the works are never on a bench, never touched, and host no other furniture inside                                                                                                                                                                                                                                                                                  | Pure recursion: smaller gears repeat the same job and the smallest gear is the base case | `f(n)` calls `f(n-1)` … down to the base case, then unwinds                                                                                           | Unmanned by default. **A human at the works is a watcher, never the drive** — hushed wonder: lids wide, mouth parted, brows high, hands still, leaning toward the open works, head craned toward the smallest gear                                                                                                                                                                                                                                                        | → `open-machine`: gears are exposed, meshed, unmanned and untouched, never on a bench; the design machine sits on a bench with hands inside it, shows miniature structure furniture (hooks, plates, a rope-line, bins, a miniature chain) and never a gear                                                                                                                                                                                                                                                                                                                         |

**Structure-transform family** — the solution rebuilds the structure.

| Beacon (`id`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Stable meaning                                                                                                             | What the student infers                                                                                                         | Working face & body recipe (performer)                                                                                                                                                                                                                                                                           | Confusable with → the guard (binding)                                                                                                                                                                                                                                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Family table** `family-table` — two groups' tables pushed together into one family table, a visible seam where they meet; each table carries a cluster of one kind of object (mugs on one, plates on the other), distinct from the other table's, **no people seated**; the root is a single larger chair at the head of the joined table; `find` = chairs dragged up toward the head chair; union by size = short straight drag scuffs under the smaller table's legs ending at the seam, the larger table undisturbed with its head chair, scuffs nowhere else (`drag-scuffs`, §5); the performer's hands one per table    | Union-find: join two sets; the root is the family head                                                                     | `union(a, b)` attaches one root under the other; `find` walks to the head chair (path compression: chairs dragged up the table) | Joining joy: brows soft, eyes open, closed-mouth smile, chin up, arms wide over the joined tables, one hand flat on each, weight centred                                                                                                                                                                         | → `minions`' table: the family table is two visibly different tables butted with a seam; the D&C table is one continuous table. → `shortest-rope`: its tables stand apart, tied by rope, never butted                                                                                              |
| **Shortest rope first** `shortest-rope` — the two nearest tables tied with the shortest rope on the floor; ropes of visibly different lengths laid out; one slack rope dropped because both its ends already sit at one table                                                                                                                                                                                                                                                                                                                                                                                                  | Minimum spanning tree (Kruskal): cheapest edge first; skip any edge that closes a loop                                     | sort edges by weight; `if find(u) != find(v): union and take` else skip                                                         | Appraising: one knee down, one eye narrowed to a slit with the cheek pushed up, head tilted toward the ropes, lips pressed, fingers pinching two ropes to compare, the dropped rope behind the heel                                                                                                              | → `family-table`: tables apart and tied, never butted; the dropped slack rope is the tell. → `re-link`: ropes lie on the floor between tables, never hang from a ceiling                                                                                                                           |
| **Re-link** `re-link` — welding two chains into one, or reversing a chain link by link, each link clipped to its next only — both ways only when the spec declares a doubly linked list (§5) — under the chain-workshop ceiling                                                                                                                                                                                                                                                                                                                                                                                                | Linked-list surgery: pointer rewiring                                                                                      | `prev, curr, nxt` — re-point one link at a time; merge by taking the smaller head                                               | Live-link calm: brows level, lids relaxed, closed-mouth smile, steady hands on the live link, unhurried shoulders, weight even; at the merge instant (two chain heads held side by side, the smaller chosen) the _two-fronts comparison_ (§8a vocabulary) is the working face — spec notes "appraisal instant"   | → the reversal modifier: the modifier turns the data row about; `re-link` is the hands on the live link re-clipping it (a reversed list shows both: clips pointing the other way behind the hands). → `barrier`: a chain never crosses a branch mouth — chains hang from the workshop ceiling only |
| **Hotel booking board** `booking-board` — a plain wooden wall board of horizontal ledges (rows = rooms) with shallow vertical grooves (columns = days); bookings are smooth coloured wooden slats lying along a ledge, overlapping where they overlap; a vertical brass rod (the current-day divider) slides in the grooves; **each row ends in its own key hook at the board's edge — part of the board, one real brass key with a round blank tag per row, never a separate pegboard**; cast portraits ride the slats as small round pinned cards (§3.4 rule 5); **no writing, no numbers, no header anywhere on the board** | Sweep line, active intervals, overlap counting, room allocation; merging = overlapping bookings fused into one longer slat | sort by start; sweep a line across; count what crosses it (keys out = rooms in use); merge when `start <= current_end`          | Counting focus: brows level, lips slightly pursed, head tilted, eyes on the slats under the hands. **Sweep instant:** one finger on the divider, the other hand holding a key. **Merge instant:** both thumbs pressing two overlapping slats into one longer slat, the divider parked at the merged slat's start | → the key cabinet (§5 hash map): the board's keys hang from its own row ends; the entry-hall pegboard never appears in an intervals room. → `shuffled-deck`: portraits are face-up cards pinned to slats; the deck is face-down and in hand                                                        |

**Traversal family** — the solution walks the structure (owners Badger and Gigabyte,
§3.1, plus these).

| Beacon (`id`)                                                                                                                                                                                                                                                                                                  | Stable meaning                                                                                                                                                      | What the student infers                                                                                                                                                                                              | Working face & body recipe (performer)                                                                                                                                                                                                                                                     | Confusable with → the guard (binding)                                                                                                                                                                                 |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Tile march** `tile-march` — a person marching tile by tile across the tiled floor applying the same rule — tiles behind flipped to the opposite checker shade (or turned face-down if the tiles carry marks), the boundary a crisp line at the trailing heel, tiles ahead untouched                          | Matrix simulation: the same rule applied cell by cell, in place — each tile changes by the board's _current_ state alone (neighbours' present values, a fixed rule) | nested loops over rows and columns; mutate in place (or into a copy); past and future visible — if a tile's new value is built from earlier _answered_ tiles in a retained solution table, use the bottom-up state of `big-head` on the tiled floor, not the march | Metronome determination: brows level, jaw set, eyes on the next tile only, mouth closed, arms swinging evenly, weight mid-stride                                                                                                                                                           | → bottom-up `big-head` on a grid: no waist-down 3:1 silhouette, no hand indicating a completed solved tile, no solution table — only the flipped/unflipped boundary at the heel. → the visited modifier: the flipped tiles are the march's own trail; no footprints       |
| **Looping footprints** `looping-footprints` — one walker's own footprints looping back under their feet — a closed ring of prints, **the fresh print landing inside an older one** (visited-modifier family, §3.3)                                                                                             | Cycle detection by a visited set: you have been here before                                                                                                         | `if node in seen: return True`; `seen.add(node)`                                                                                                                                                                     | Been here before: stopped mid-stride, head down at the old print under the boot, brows up, mouth slightly open, weight caught on the back foot                                                                                                                                             | → `two-walkers`: one walker, one stride length. → `sad-return`: a closed ring, not out-and-back. → the visited modifier: a body is stopped _on_ the ring                                                              |
| **Two walkers** `two-walkers` — two walkers on one looping path, the rear one taking strides twice as long (one print of his for every two of the other), about to land in the slow walker's print; performed by two humans (`performer:` names both, slow walker first); Buffer is never either walker (§3.5) | Cycle detection by fast and slow pointers (Floyd)                                                                                                                   | `slow = slow.next; fast = fast.next.next; if slow is fast: cycle`                                                                                                                                                    | Fast walker: long stride, eyes on the slow walker's back, arms pumping, mouth closed, weight on the front foot. Slow walker: the been-here-before recipe — stopped mid-stride, head down at the print about to be landed in, brows up, mouth slightly open, weight caught on the back foot | → `looping-footprints`: two walkers, two stride lengths, one ring. → `long-arms`: walkers on a path, never a figure spanning a row with stretched arms                                                                |
| **Lamp at the junction** `lamp-carrier` — a human carrying a lamp at the lantern corridor junction (§5), the lamp raised to shoulder height against negative space, stepping toward the next-brightest doorway (§3b bindings)                                                                                  | Shortest path on a weighted graph (Dijkstra family): settle the nearest unsettled node next                                                                         | a priority queue by distance; pop the nearest; relax its neighbours                                                                                                                                                  | Held-breath focus: brows level, lids wide, mouth closed, head turned to the next-brightest doorway, lamp raised to shoulder height, weight on the toes                                                                                                                                     | → `too-hot-too-cold`'s heat lamp: the carried lamp is in hand at the junction; the heat lamp is wall-mounted and never held. → the visited modifier's reached lamps: those are the junction's fixtures, never carried |

**Search & order family** — the solution finds or orders things.

| Beacon (`id`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Stable meaning                                                                                   | What the student infers                                                                                                                     | Working face & body recipe (performer)                                                                                                                                                                                                                                                                                                 | Confusable with → the guard (binding)                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **One real sliding window** `sliding-window` — one **glassless rectangular wooden frame**, as tall as a letter tile and spanning 3–5 tiles, standing upright on the rail so the tiles inside it are fully visible; one hand flat on each upright; never a glazed or wall-mounted window                                                                                                                                                                                                                                                                                                                                                                                                                                             | Sliding-window technique                                                                         | two indices; expand the right edge, shrink the left while the window is invalid                                                             | Leading-edge focus: brows level, eyes locked on the frame's leading edge, small closed-mouth smile, leaning in, a hand on each upright, weight forward                                                                                                                                                                                 | → `two-windows`: the one real window spans several tiles and always has a hand on each upright; two windows are two one-tile frames on parallel rails with no hand on either. → `long-arms`: a frame is furniture, arms are body — a long-arms room has no frame anywhere                                                                                                                                                                  |
| **Two real sliding windows** `two-windows` — two glassless frames, **each exactly one tile wide — a point, not a range — one on each of two parallel rails**, untouched tiles around them; static cue only, no visible motion required; a furniture beacon, `performer: none`                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Two-pointer technique — two independent indices over two sequences (selector below)              | `i` on one sequence, `j` on the other, each stepping forward on its own rule (merge two sorted arrays, compare version strings, interleave) | Furniture — no performer face. Any human in frame is a support performer of another fired beacon or the room's `witness:` (reaction aimed at the oddity); no human stands idle between the frames                                                                                                                                      | → `sliding-window`: two one-tile frames with no hand on either; the one real window spans several tiles, a hand on each upright. → `long-arms`: windows are furniture, arms are body — never both in one room                                                                                                                                                                                                                              |
| **Long reaching arms** `long-arms` — a human whose arms stretch to span a sequence or interval, one hand on each end. **Proportion spec:** arms at least three times canon length, straight (elbows locked), held horizontal at shoulder height, sleeves stretched to match; each hand flat on its end object; torso and legs canon; the span wider than the figure is tall                                                                                                                                                                                                                                                                                                                                                         | Two pointers spanning a sequence or interval                                                     | `l, r` on one sequence, moving one each step — converging from the ends, or the write hand trailing the read hand (selector below)          | Stretched concentration: brows raised, lips pressed, head and eyes turned to the hand about to move (the shorter side), the other hand still anchored, weight square                                                                                                                                                                   | → `two-windows`: arms are body, never furniture; a long-arms room has no window frame anywhere. → the chibi canon: only the performer has stretched arms — the prompt carries the limb contrast line (§12). → two Buffers (§3.5): on strings the tortoises span; long arms never do                                                                                                                                                        |
| **Too hot, too cold** `too-hot-too-cold` — a hot-and-cold shower, coffee, oven, lamp, or thermostat inside a narrowing place; the performer tests the midpoint. **Hosts, tightened:** the lamp is always a wall-mounted heat lamp, never held or carried; the thermostat a plain dial without numerals; on a bin run the host is a row of identical vessels (jars, mugs, bowls), odd in count (5 or 7), graded from frost-rimed at one end to steaming at the other. **Temperature tells are steam (thin rising wisps) and frost (white rime), never glow.** The tested thing sits at the **exact middle of what remains open**, and the closed-off part is **visibly half** of what was open (sliding partitions, stacked grooves) | Binary search: test the midpoint and discard the impossible half                                 | `lo, hi, mid`; compare at `mid`; move `lo` or `hi` past it                                                                                  | Comparison: testing hand ON the midpoint; head jerked back, brows up, mouth open (too hot) OR leaning in, brows knotted, lips pursed (too cold); the other hand already pushing the discarded half away (a partition, a lid); weight shifted off the rejected side                                                                     | → `lamp-carrier`: no lamp is ever in hand here. → `split-staircase`: partitions and vessels on one run, never flights. → `null-doorway`: the midpoint hand stays ON the tested thing, mouth open, steam or frost on it; invalidity withdraws the hand holding the piece, mouth tight                                                                                                                                                       |
| **Split staircase** `split-staircase` — a staircase that splits at every landing (at most three landings visible — §3a's ≤3-deep rule, mirrored); a comparison at the landing rejects one flight and continues down the other — **the rejected flight visibly discarded: dark, roped, or folded**; the target value rides on a tag at the performer's chest or on the open palm, never in a third hand                                                                                                                                                                                                                                                                                                                              | Binary-search-tree lookup: compare at the node, discard one subtree, descend into the other      | `if target < node.val: go left else go right`, one landing per level                                                                        | Squint-and-choose: one eye narrowed to a slit with the cheek pushed up, chin tucked, head tilted from the landing's value to the chosen flight, **the performer at full height on the landing facing DOWN the well, one boot already on the chosen flight, the free hand a flat palm held toward the discarded flight**                | → the depth-scale body (§5 Tree): the depth-scale body stands still on a landing facing UP the well, palm on that landing's rail, a flight above and below; the BST performer faces DOWN, one boot on the chosen flight, palm to the discarded one — and in a split-staircase room the performer at full height on the landing _is_ the depth-scale body. → runtime danger (§7a): room-wide fire spread is ambient, while the actual staircase remains the data structure and lookup action |
| **Taller arrival** `taller-arrival` — a canonical human arriving at the exposed end of a height-ordered canonical lineup causes each shorter lineup member there to step aside. **The performer's height is the arriving value:** choose distinct canonical humans whose established frames make the required comparison legible; Tya, Dex and Ness are the default lineup and H the default arrival when all exposed values pop. The lineup recedes in depth from its exposed near end; yielding members step a half-pace sideways out of line so the gap reads at thumbnail; no identity repeats and every face, hair, costume and palette remains canonical                                                                                                                                 | Monotonic stack: pop until order is restored                                                     | `while stack and stack[-1] < x: stack.pop()`, then push `x`; each popped one is answered by the arrival                                     | Arrival — brows up, mouth closed with the corners up, chin up, chest forward, mid-stride. The yielding lineup members — resigned step-aside: brows soft, lids down, mouth flat, shoulders down, a half-turn away, weight on the outside foot                                                                                           | → `shelf-rank`: the monotonic stack is people on the floor; the heap is objects on a shelf — never people on a shelf, never objects stepping aside. → `height-lineup` alone: no additional arrival stands at its exposed end and no lineup member is mid-step-aside. → generic people: forbidden; every visible person is canonical                                                                                                                                       |
| **Shorter arrival** `shorter-arrival` — the inverse histogram-stack cue: a shorter canonical human arrives at the exposed right end of a height-ordered canonical lineup; taller people to the left yield a half-step while the newcomer stays grounded. Preserve each canonical identity and the rightmost-shortest screen direction. | Monotonic increasing stack: pop taller histogram bars when a shorter height arrives | `while stack and height[stack[-1]] > x: stack.pop()`, then push the current index; the popped bar gets its right boundary | Arrival — brows up, mouth closed, chin up, one foot entering; yielding taller people keep resigned half-turn and hands down | Use only when the actual pop condition is greater-than on a shorter arrival, especially largest rectangle in a histogram. `taller-arrival` remains the less-than pop and must never be substituted for this inverse. |
| **Shelf rank** `shelf-rank` — the trophy shelf (§5) whose slots are a visible size order with the watched extreme in the top slot; the performer's one instant is a **re-ranking** — bounded (exactly k slots): the newcomer lifted into its graded slot, the loser tipping into the bin below; unbounded: the top trophy lifted off onto the output row while the next-best slides up one slot                                                                                                                                                                                                                                                                                                                                     | Heap push/pop loop (size-k heap, k-th largest, top-k, merge-k, a priority queue popped in order) | `heappush` / `heappop`; `if len(heap) > k: heappop`; `while heap: pop the best`                                                             | Gatekeeper's appraisal (keeping only the top): brows drawn down, chin tucked, lips pursed, eyes on the watched top slot only, **one hand lifting the newcomer to its slot, the other already nudging the loser over the edge — or lifting the top trophy off onto the output row** — push and pop in one body, weight on the back foot | → `greedy-grab`: a vertical shelf in size order with a bin or output row and no gap (the slot refills); greedy is a horizontal row with a gap and no bin. → the plain stack (§5): a heap shows size order and a re-ranking; a stack shows a plain tower and no order, and no human lifts its plates. → `taller-arrival`: objects on a shelf, never people                                                                                  |
| **Shuffled deck** `shuffled-deck` — a shuffled face-down deck of cards, **as big as a loaf of bread and fanned in an arc so every back shows** (§9 scale-up); one card drawn blind and held high. **Three frozen instants:** _pivot_ — the drawn card standing at a partition divider; _reservoir_ — the deck growing one card per item passed, the drawn card held high; _shuffle_ — the drawn card being swapped into the bin the walker stands at, bins already passed turned face-down (the visited modifier), **no divider**                                                                                                                                                                                                   | Random choice or randomized selection (a quickselect pivot, a reservoir keep, a shuffle)         | `random.randrange`; a random pivot; keep the k-th with probability `1/k`                                                                    | Blind draw: head turned fully away from the deck, eyes shut, brows high, mouth a small round "o", the drawn card held high at full arm's length, the deck fanned in the other hand, weight back                                                                                                                                        | → `booking-board` portraits: the deck is face-down and in hand; portraits are face-up cards pinned to slats. → the partitioning modifier: the divider stands only in the pivot instant; a shuffle room has none                                                                                                                                                                                                                            |

**Data cue** — the user's one lexicon row that is not a technique. It is listed here so the
lexicon is complete, but it is **staging** (§6): it never anchors, never sits on the §4
ladder, and costs one DATA group, not a character.

| Beacon (`id`)                                                                                                                                                                                                                                                                  | Stable meaning                                                     | What the student infers                      | Face & body (canonical people-as-data)                                                                                                                                                                                    | Confusable with → the guard (binding)                                                                                                                                                                                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Height lineup** `height-lineup` — a height-ordered lineup of 2–3 distinct canonical humans chosen from Tya, Dex, Ness and H (people as data, §6), exact face, hair, costume and palette, one grounded row; **screen direction is binding: the rightmost person is shortest and every person is taller moving left, so right-to-left reads small → large** | Greater value — a data cue, not a technique: it stages comparisons and makes Sorting rooms inferable without numerals | the values themselves; heights are the array | Unyielded lineup members hold the waiting-in-order posture (brows level, hands at the sides, weight even); members at the exposed end hold the step-aside (§8a); identity and costume remain unchanged and carry no algorithm meaning | → `taller-arrival`: the bare lineup has no additional arrival at its exposed end. → generic people: forbidden; no anonymous avatar, grey coverall figure or mannequin. → the trophy shelf: people remain grounded on the floor, never objects on a shelf. → the frequency piles: piles are goods, never people |

**Substrate & structure-star** — the solution is arithmetic, bits, or the structure
itself.

| Beacon (`id`)                                                                                                                                                                                                                                                                                                                                                                                                                                 | Stable meaning                                                              | What the student infers                                                                     | Working face & body recipe (performer)                                                                                                                             | Confusable with → the guard (binding)                                                                                                                                                                                                                        |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Chalk pair** `chalk-pair` — a chalked transformation pair on a board at chest height: object A, chalk arrow, visibly changed object A′ (3 coins → 9 coins), the objects and the arrow spanning a table top (§9 scale-up); the chalk arrow is math's alone — the chalk X is Badger's dead end only, and there are no chalk ticks (§3.3)                                                                                                      | Math / cipher: a closed-form mapping                                        | the formula or mapping applied directly — no search, no table                               | Transformation wonder: eyes and mouth round, brows high, arms lifted, chalk mid-air, weight on the toes                                                            | → Badger's chalk X: the pair is A, arrow, A′ on a board at chest height; the X sits at a tunnel mouth only                                                                                                                                                   |
| **Byte switches** `byte-switches` — **exactly eight identical toggles in one horizontal row** at shoulder height on a plain wall — hand-sized levers on a board as wide as the performer's arm span (§9 scale-up), never tiered or stacked, no panel door, no hierarchy — some on, some off, one being flipped                                                                                                                                | Bit manipulation                                                            | masks, AND, OR, XOR, shifts — the answer lives in the bits                                  | Methodical: brows level, lips pressed, index finger on one switch, the arm along the row, eyes on that switch, head still                                          | → the breaker panel (§5 segment tree): a hinged metal panel of tiered switches in three sizes, each upper switch visibly spanning the ones beneath, mounted with its top above head height — never a single flat row of eight                                |
| **Magnifying glass** `magnifying-glass` — a **dinner-plate-sized** magnifying glass held over the furniture's telling detail, brush in the other hand; **the telling detail under the lens is always the structure's operation frozen** — a tag hanging on the one hook that matches it, the top plate alone lifted, the front of the rope-line being served — never an idle piece of furniture                                               | The data structure itself is the idea (structure-star rooms, §4.3)          | pick the structure: a hash map's `O(1)` hook, a stack's top-only plate, a queue's rope-line | Detail fascination: leaning in past comfort, lens an inch from the detail, head craned over it, lids wide, mouth slightly open, brush paused, weight over the toes | → `shelf-rank` / the plain stack: under the glass the top plate is lifted a hand's width by no human — a human lifting from a shelf is the heap. → every performed beacon: the glass never appears beside another beacon's props (structure-star rooms only) |
| **Open machine** `open-machine` — both hands inside the open-panel machine on the workshop bench (§5; the design course, §4.4); the machine's internals are **miniature data-structure furniture (hooks, a plate tower, a rope-line, bins, a miniature chain for a cache's list) — never gears**; its front carries one control per public method — a feed slot, one lever or crank, a delivery lip — at most three (§5 implementation props) | Designing the object: its API is the room, its internals are the structures | the class and the structures it holds (the LRU's map + list, the rate limiter's queue)      | Absorbed: lids lowered, mouth slightly open, head tilted as if listening to the mechanism, wrists deep in the panel, weight on the elbows                          | → `gear-nest`: the design machine sits on a bench, has hands inside it and no gear; the gear nest is never on a bench, never touched, hosts no other furniture                                                                                               |

**Validity marker** — the owner Mr. Null, listed here so the lexicon is complete.

| Beacon (`id`)                                                                                                                                   | Stable meaning                      | What the student infers                                            | Working face & body recipe                                                                                                                                                                                                                                                                                                                                      | Confusable with → the guard (binding)                                                                                                                                                                                                                                                                                                                                                                     |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Mr. Null through a doorway** `null-doorway` — Mr. Null visible through a row, column, or diagonal doorway from the candidate placement (§3.1) | That placement or choice is invalid | the constraint check fails here — `if not valid(choice): continue` | Mr. Null: none — blank white eyes, no mouth, perfectly still. The human at the candidate (a support performer of `null-doorway` when the anchor is the sad return, §3.5): **invalidity recoil — brows up, lids wide, mouth pulled tight, head pulled back, the piece held back against the chest in the withdrawn hand, weight back and away from the doorway** | → `barrier` / the trap door: Mr. Null stands in an _open_ doorway on the attack line, never barred, never boarded. → `sad-return`: the recoil body stands at the candidate; the returner walks a different row back — one body never does both (§3.5). → `too-hot-too-cold`: the recoiling hand here is withdrawn holding the piece, mouth tight; the midpoint hand stays on the tested thing, mouth open |

**Two-pointer selector (binding).** Converging pointers, or two pointers on ONE
sequence (`l, r` inward; read/write; a same-array partition) → `long-arms`, always. Two
independent forward indices over TWO sequences (merge two sorted arrays, compare version
strings, interleave) → `two-windows`, one one-tile frame on each of two parallel rails,
`performer: none`. Fast and slow pointers on a linked list → `two-walkers`. Two strings,
or the two ends of one string, compared character by character → **two Buffers** (§3.5),
and neither `long-arms` nor `two-windows` fires. A room never contains both a long-arms
performer and a window frame; the spec notes name which clause fired.

**Thumbnail classes (binding).** Every beacon states how it reads at ~200 px, and the
prompt's `[BEACON]` line repeats that tell (§12, §13 thumbnail test):

| Class | Reads by                                                   | Beacons                                                                                                                                                                                                                                                                                | Rule                                                                          |
| ----- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| **S** | body or furniture silhouette alone                         | `big-head`, `rolled-sheet`, `long-arms`, `minions`, `minion-basket`, `taller-arrival`, `sad-return`, `two-walkers`, `split-staircase`, `sliding-window`, `two-windows`, `gear-nest`, `booking-board`, `family-table`, `tile-march`                                                     | the silhouette carries its proportion spec and contrast line where one exists |
| **P** | a prop held above the shoulder line against negative space | `shuffled-deck` (card high), `shelf-rank` (trophy lifted), `lamp-carrier` (lamp raised), `chalk-pair` (arms up at the board), `byte-switches` (arm along the row)                                                                                                                      | the prop is scaled up (§9) and held above the shoulder line                   |
| **D** | its setting                                                | `magnifying-glass` (at the cabinet), `re-link` (under the chains), `shortest-rope` (on the floor between tables), `looping-footprints`, `barrier`, `greedy-grab`, `too-hot-too-cold` (in the narrowing place), `open-machine` (at the bench), `null-doorway` (the doorway on the line) | anchors only in a setting whose silhouette names the family                   |

### 3.3 Natural Implementation Modifiers — helper steps, subordinate by design

Modifiers name the small implementation moves. They are binding in meaning and **remain
subordinate** when they support a larger algorithm: drawn into the data, the floor, or the
performer's hands — never as a second focal action, never with a performer of their own,
never outshining the anchor. They cost no character. A modifier anchors only when it is the
whole solution (a pure sort, a pure count) — then it is performed like a beacon, by any
human.

| Modifier                                 | Natural cue                                                                                                                                                                                                                                                                | What the student infers                                                  | How it rides under the anchor                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Confusable with → the guard (binding)                                                                                            |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| **Sorting** | Outside the Sorting collection, a sorting modifier can be the already ordered DATA itself: numbered jars or objects arranged by size, length, time, or another legible rule. In the Sorting collection, every room includes a grounded `height-lineup` of 2–3 distinct canonical people, shortest at screen-right and rising strictly right-to-left; their silhouettes show the performed sort without numerals | Sorted input enables an ordered scan; a Sorting-collection lineup indicates `sort()` or a sorting algorithm | The canonical lineup is one DATA/output group in the room, never an anonymous grey row and never a second human performing the sort; active algorithm objects or an in-progress swap may remain beside it. A sorting modifier outside the Sorting collection may ride directly on its naturally ordered DATA when adding a second group would obscure the anchor | → `greedy-grab`: the ordered people or objects have no gap or held item; the greedy row leaves a visible gap |
| **Frequency counting**                   | Repeated real goods grouped by value in distinct trays or piles; the number of copies means frequency (pile height when stacked)                                                                                                                                                                                                | a counter map (`Counter`, `freq[x] += 1`)                                | The counted groups are the staged DATA; the anchor reads the largest group; on the compositor's bench the piles live in a flat wooden type case — a shallow tray of identical compartments in a fixed grid, identical tiles stacked per compartment (taller = more), most compartments visibly empty, every compartment present whether filled or not: a fixed array `cnt[26]`, not a map (`string-type-case`, §5)                                                                                                                                               | → `height-lineup`: counted groups are goods, never people                                                                                 |
| **Visited or seen**                      | Footprints, opened doors, reached lamps, lit or flipped tiles, hung tags, or completed plots that naturally belong to the activity — **never chalk** (the chalk X is Badger's dead end, the chalk arrow is math)                                                           | a visited set / marked cells — never revisit                             | On the floor behind the traverser; Gigabyte's settled rings and Badger's trench are visited marks; on the pantry run, bins behind the performer have their hinged lids flipped up and bins ahead stay lidded, the boundary at the performer's hip (`open-lids-behind`, §5 implementation props — the early-return and `continue` stagings ride on it); on the corkboard, reached photos are turned face-to-the-board on their pins, blank backs out, strings still attached, the one being visited half-turned under the hand (`corkboard-photo-flip`) | → `sad-return` / `looping-footprints`: visited marks have no body walking them back and no closed ring with a body stopped on it |
| **Partitioning**                         | A real divider separates meaningful groups such as ripe/unripe fruit, clean/dirty laundry, or accepted/rejected parcels                                                                                                                                                    | partition around a pivot or predicate; two regions with an index between | A physical divider across the DATA; the drawn pivot card (`shuffled-deck`, pivot instant) may stand at it                                                                                                                                                                                                                                                                                                                                                                                                                                              | → `shuffled-deck`: the drawn card stands at the divider only in the pivot instant; a shuffle room has no divider                 |
| **Reversal**                             | A procession, row of carts, or letter tiles with their **whole order reversed end to end** — first becomes last while each symbol stays upright and readable; the row stands still, with no footprints or lone walker (one figure walking back is the sad return, §3.2) | reverse in place (swap from both ends) or walk the list backwards        | The DATA row itself is reversed in place behind the anchor's hands; for a linked list, the chain's clips now point the other way (`re-link`). A backwards iteration (`for i in range(n-1, -1, -1)`) is this modifier's turned-about row — never a performer working from the deep end back toward the door (depth is phase order, §2)                                                                                                                                                                                                                  | → `sad-return`: a row, standing still, no prints — never one walker                                                              |
| **Running total or prefix accumulation** | Measuring cup, graduated tank, or receipt — a transparent or tallying vessel whose fill level is visible — containing everything gathered earlier                                                                                                                          | a prefix sum / running total carried forward; `total += x`               | The vessel in the performer's free hand, filling along the run. **One vessel family, three stagings** (§5 implementation props): in hand = the running total; one identical vessel at each END of the run with mirrored fills = two passes from opposite ends (`two-end-vessels`: prefix and suffix); a shelf of prefix jars including an empty base jar above the run, fills never decreasing door → light for nonnegative input, no big head in frame = the stored prefix array (`prefix-vessel-row`). **Never a basket** — the basket is the `minion-basket` return value (§3.2)              | → `minion-basket`: a basket in frame is always a returned or collected result, never an accumulator                              |
| **Duplicate detection**                  | Two unmistakably identical shoes, keys, parcels, or household objects among otherwise distinct items                                                                                                                                                                       | a seen-set hit; `if x in seen`                                           | The twin sits inside the DATA group; the anchor's action meets it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | → the oddity (§8): the twin is the modifier's own cue, never the room's oddity                                                   |

**Sorting state distinction.** An already ordered run shows the completed
prerequisite; a hand actively moving one item into its size-correct position
shows the helper step under way. Neither is a greedy commitment. A greedy grab
requires the locally best feasible item taken for the answer, with its old slot
left empty. Keep those three moments visually distinct in art and quiz questions.

**Comparator / custom ordering** is the sorting modifier **keyed by a visible rule** — a
tray re-graded by soonest-ending, cheapest-per-weight, or another rule the eye can check,
the old arrangement swept aside behind it. It is not a separate owner or beacon: the visible
rule says what "best" means, and the re-graded collection rides under the anchor like any
sorted DATA (a human performs the ordering only when the ordering is the whole solution).

**Cycle detection** is the `looping-footprints` beacon (a visited-set hit) or the
`two-walkers` beacon (Floyd), §3.2 — the visited family's two members that anchor on
their own.

**Two-pass accumulation exception.** `prefix-suffix-pass` is a performed modifier
anchor only when the reference solution consists of a left prefix pass followed by a
right suffix pass. Its complete visual signature is the `two-end-vessels` prop: one
graduated vessel filling in the performer's hand, its identical finished counterpart
at the far end, and an output row receiving the combined values. The two vessels are
one accumulation idea and one focal action, not two pointer walkers or two simultaneous
jobs. When another technique anchors, stage `two-end-vessels` as subordinate furniture
and do not label it a beacon. The current pass, stored earlier pass, and output must each
be distinguishable at thumbnail size.

**Chalk is reserved.** A chalk X is Badger's dead end only (§3.1); a chalk arrow-pair is
math only (`chalk-pair`); chalk is never a visited mark.

### 3.4 The Free Human Repertory — casting by emotion, never by technique

Nine humans, canonical identities frozen, owning nothing. The sole age transformation is
the identity-preserving `aged-wait` comparison (§3.7); every other inference keeps the
canonical age. Only the explicitly prescribed `big-head`, `rolled-sheet`, `long-arms`
and matching-minion beacons alter proportions, exactly as their contracts require. Each has an **emotional home range**
(the states they carry most legibly) and a **physical fit** — body facts that make some
beacons read faster on them. This grammar sanctions exactly two default humans: Prof.
Quest for `magnifying-glass` and `open-machine` (personality) and H for the depth-scale
body (height) — defaults, never ties (below). Everything else is fit, not default: the
spec names the performer, and any human may perform any beacon. Signature face recipes
are in §8a(c); **a home-range word with no recipe in §8a(c) is not a casting reason.**
The verbatim paste blocks for the prompt are in §3.6.

**Array-dimension character copies (Arrays and Dynamic Programming only).** Inspect the
designated Go solution, including its input arrays and retained or rolling state. A real
2-D array or matrix requires the original human performer and **one full-size identical
twin**: two copies total, placed at its two index directions (row/column, item/field,
or bucket/entry, as the solution actually uses them). A real 3-D array
requires the original performer and **three full-size identical clones**: four copies
total, placed at the origin and along its three axes. Each copy has the same canonical
face, hair, costume, body scale and technique-bearing proportions; their distinct
positions and hand actions show which dimension each attends to. Keep the data and
answer unobscured. These are full-size dimension cues, never `minions`, recursion,
duplicate input values or extra independent workers. Two separate 1-D arrays, a map
keyed by an index tuple, and a queue of fixed-size state tuples do not trigger this
rule. Record the array rank, human and distinct positions in `dimensionClones`; count
all copies in the density ledger. Remove optional witnesses before crowding the
frame; the four-person minimum for 3-D is a narrow dimension-cue exception.

| Human              | Canonical look (verbatim canon)                                                                      | Emotional home range                                          | Physical & personality fit — never a technique                                                                                                                                                              | Costume & exclusion notes                                                                                                                                                                                                                                                                                                                                                     |
| ------------------ | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **PROF. QUEST** 🎒 | White-haired explorer, goggles, giant backpack                                                       | scholarly delight (curiosity), fluster; the weary explorer    | **Default by personality** for `magnifying-glass` (structure-star) and `open-machine` (design course); a natural expedition leader for minions; the weary trudge reads at thumbnail                         | The backpack-as-parts-bin is his prop only when he is cast at the open machine; the magnifying glass is any human's                                                                                                                                                                                                                                                           |
| **H** 🕵️           | **The tallest human in the cast** — tall dad, navy shirt, gold star badge on chain                   | appraisal, dry skepticism, patience                           | **Fastest read by height** for the depth-scale body in tree and trie rooms (§5) — first choice only when variety allows (any adult-frame human serves); a big frame — arrivals and recoils read fast on him | His height is the room's measuring stick wherever he stands                                                                                                                                                                                                                                                                                                                   |
| **NESS** 🧶        | Teen detective, long dark curls, black jacket, gold badge                                            | suspicion, hunting intent, wry skepticism; sadness reads well | Lean teen frame: hunts, crouches, and the empty-handed trudge read in silhouette                                                                                                                            | Her thread and shears are retired; the chalk X on a dead end is Badger's alone (§3.3)                                                                                                                                                                                                                                                                                         |
| **TYA** 👧         | Small girl, high ponytail, pink hoodie, "T" tee                                                      | crisp focus, eagerness, quick shock                           | **Smallest frame** — either DP-direction proportion or long arms reads at once on her; shock reads at thumbnail                                                                                             | —                                                                                                                                                                                                                                                                                                                                                                             |
| **LEO** 🥾         | 8-year-old, huge round glasses, olive jacket, oversized boots                                        | recognition, pondering, shy wonder, dejection                 | Small frame, huge glasses: calm recognition and small dejection read in profile                                                                                                                             | —                                                                                                                                                                                                                                                                                                                                                                             |
| **BEN** 🍩         | Big kid, navy hoodie with badge, warm grin, pink donut in hand (canon)                               | decisive joy, appetite, wide-eyed surprise                    | **Big frame** — a taller arrival, a decisive grab, a wide recoil read fast on him                                                                                                                           | **Never the sad return** — his donut is canon in hand, so he is never empty-handed; the donut is a personal treat, never data. **One hand always holds the donut:** cast him only on one-handed beacons (`greedy-grab`, `taller-arrival`, `chalk-pair`, `byte-switches`) or as witness — never on two-handed beacons |
| **LINK** ⛓️        | Boy with goggles, green jacket, chains clipped at his belt (in both hands only in linked-list rooms) | craft calm, wince, relief                                     | Steady hands: careful, finished-work calm and the wince read in profile                                                                                                                                     | Chains come off the belt into his hands only when he performs `re-link`; chains in hand elsewhere would read as a list cue                                                                                                                                                                                                                                                    |
| **BRUNO** 💪       | Bald muscular man, beard, black "UNO" tee                                                            | warmth, protectiveness, strength, steadiness                  | **Biggest frame** — carries heavy DATA, plants wide stances, a natural main human for strongman minions                                                                                                     | —                                                                                                                                                                                                                                                                                                                                                                             |
| **DEX** 🧙         | Boy wizard, wild purple hair, rune-covered coat                                                      | wonder, mischief, chance, sheepishness                        | Wild hair silhouettes at thumbnail; wonder and mischief read in profile                                                                                                                                     | His chalkboard and shaker jar are retired as _his_: the chalk pair is anyone's beacon, the jar is replaced by the deck                                                                                                                                                                                                                                                        |

**Defaults are not a tie-break.** Variety (rule 1) outranks a default whenever the hallway
neighbor already stars that human — a Quest-led structure-star room next to another
Quest-led room recasts the second.

**Casting rules** (binding, in priority order; the spec records the outcome in `cast:`,
`performer:`, and `witness:`):

1. **Cast for variety first — and it is binding.** Adjacent rooms on a hallway do not star
   the same human (§5b neighbor contract) — casting is a locus-distinctness tool, not a
   habit; **a hallway of Quests is a hallway of one room.** Owners repeat by necessity;
   humans need not. **Spread law:** for a beacon used in N rooms, a human may perform it in at most
   `max(1, floor(0.4 × N))` rooms (the one-room allowance makes small samples possible), never in two of any three consecutive hallway
   rooms that use it, and never more than three times per wing; the encoder checks the
   beacon → performer history before casting (tracked per beacon in the spec validator,
   §14 registry). The depth-scale body (§5 Tree row) counts as starring for this rule.
2. **Cast for physical fit.** Depth needs an adult frame (H, Bruno, Quest, or Ness against
   a stairwell or drawer wall); either directional `big-head` state or long arms is drawn
   on whoever is cast, canonical costume intact, proportions changed — **the top-heavy or
   waist-down 3:1 silhouette reads fastest on a small
   frame; a `taller-arrival` needs the height its value needs** (§3.2); minions are
   **smaller copies of the chosen main human**, same costume, same hair, half the height,
   at most 3; Ben only on one-handed beacons (table above).
3. **Cast for emotion.** The beacon's recipe is performed by whoever is cast; a home range
   makes it land faster — a recoil lands fast on a wide-eyed Ben or a shocked Tya, a
   held-breath hunt on Ness — but a home range is **never a reason to repeat a pairing**,
   and a signature recipe (§8a(c)) that equals a beacon's working face is NOT a reason to
   cast that human for that beacon. The state is written as a recipe either way.
4. **A human certifies nothing.** Leo in a room does not mean DP; only the big head does.
   Specs, captions, and narration never say "the Leo room" for a technique — they say the
   beacon. If a reviewer can name the technique only because they know who is standing
   there, the room fails the §13 inference test.
5. **Cameos are free but constrained.** Cast portraits may cameo on the hotel booking
   board's slats — thumbnail-small round pinned cards, at most four, silhouette-level
   likeness, closed-mouth calm (the §8a neutral-face ban is waived only for these), never
   the starring human of this room or of either hallway neighbor, never in the first-read
   path — a way to put a human on the wall without spending a character.
   **Age-comparison exception (§3.7):** one unframed photograph of this room's performer
   at their canonical younger age is evidence, not a cameo. It depicts the same costume,
   face structure, hair silhouette and identifying accessory, uses the same rendered
   character style, has no writing or strings, and costs one salient element. It never
   supplies a second live copy, graph node, second performer or additional face reaction.
6. **The witness may be beacon-free.** When the anchor must keep a working or state face,
   cast one human purely to carry the reaction — smaller, body and gaze aimed at the
   oddity, recorded as `witness:` (and in `cast:`). **Placement:** a witness stands one to
   two paces inside the room on a side wall at the plate's near edge, or mid-depth beside
   the data — never "at the door" (the entry wall is the wall the camera never shows, §8b,
   §9). A beacon-free human who is _not_ reacting is an idle mascot and fails §9, except
   a named §3.7 participant whose body supplies that cue's required evidence. Record that
   participant under `inferences` and in `cast`; their one working/state face cannot
   also carry a reaction, and they cost a character.

### 3.5 Combos, Pairs & Bans

**Binding combos** (the pair is the cue):

- **Badger + maze** = DFS with recursive backtracking.
- **Gigabyte + maze** = BFS. **GIGABYTE ⇒ BFS. BADGER ⇒ DFS.** The owners never appear
  for anything else.
- **Two Buffers** = compare two strings; **two Buffers at opposite ends** of one rail =
  palindrome check (they count as co-anchors, §4). **This combo IS the two-pointer cue for
  string comparison:** when two strings, or the two ends of one string, are compared
  character by character, two Buffers anchor and neither `long-arms` nor `two-windows`
  fires (one beacon per technique, §3; the §3.2 selector). `long-arms` / `two-windows`
  are for pointers over non-string sequences and intervals.

**Pairs with chemistry** (an owner or beacon with another, one shared action or one
hand-off): **Badger + the sad return** (the human trudging back is the backtrack Badger's
tunnel implies — anchor plus support, §4) · **Gigabyte + the bicycle** (Kahn's layers,
§5a) · **Badger + the bicycle** (DFS post-order, §5a) · **Buffer + one real sliding
window** (a window over tiles) · **the sorting modifier + any search beacon**, staged as
depth stations (§2) · **minions + laughing minion with a basket** (the D&C call and its
return). Any human may pair with any other — there are no human pairs to protect.

**Owner bans & marker rules** (binding):

- **Buffer** is never the slow pointer and never either of the `two-walkers` (his presence
  must stay a reliable "strings" certificate) and never the room's reaction witness (§8a)
  — his non-reaction is a gag, usable only beside another character's true reaction.
- **Badger's** old prefix-sum mode is retired — prefix accumulation is a modifier (§3.3);
  **Gigabyte's** old heap mode is retired — the heap is furniture (§5) worked by the
  `shelf-rank` beacon (§3.2).
- **Mr. Null** is a marker, never an anchor: at most one per room; costs one salient
  element but no character slot; never wears an emotion (blank eyes, never reacts, never
  the witness); never touches the anchor or any character; **the human at the candidate
  carries the invalidity recoil** (§8a) — a support performer of `null-doorway` when the
  anchor is something else; he is the only static-textured thing in the room (§9); absent
  unless invalidity is part of the idea. **Null and the sad return never share a
  sightline:** when both appear, the doorway is on the line from the _candidate_ tile a
  human has just recoiled from (the recoil body, §8a), and the sad return walks a
  _different_ row back — invalidity is a recoil at the tile, backtracking is the walk away
  from an exhausted row; one body never does both.

**Prop reservations** (binding — one object, one meaning across the corpus; these join the
reservations stated in §3.2–§3.3, §5, §8b and §9, and the implementation props of §5 ride
on them):

- **Bin lids** (hinged, on the pantry run) and **drawer fronts**: open = done, closed = not
  yet; exactly one closed between opened ones behind the performer = `continue`. **A
  plate-sized lid** seating on the top plate = a matched pair (stack). Jar lids carry no
  meaning.
- **The sliding peg** on a wall post or door-jamb = best-so-far; **a single data item on a
  plain stool or saucer** = the best object so far; nothing else rides a peg, and a stool
  seats a witness or holds that one item, never a second slot or a bin.
- **Hooks and rings:** ordinary chains hang straight from plain ceiling hooks; an oversized
  blank ring of a different dull metal between hook and first link = a dummy head; a bare
  hook among hung ones = a miss (`if k not in d`); a tag alone = set, a pouch or fob on a
  cord beneath the tag = map value, identical tags stacked on one hook = counter.
- **The wrist-cord snap-hook** on the link ahead of the live link = saved `next`; never in a
  doubly-clipped chain room.
- **Cord:** a short slack cord lashing two unlike objects off a hook = a tuple; knotted
  tag-to-tag is Two Sum's oddity (§11) and nothing else.
- **Rope** carries three meanings, kept apart by setting: the queue's rope-line (ticket
  hallway), Kruskal's floor ropes (`shortest-rope`), the roped-off flight
  (`split-staircase`); never a fourth.
- **Paper arrowheads** live on strings only (corkboard, bike stand) and mean edge
  direction; never on a lintel, a tile or the floor — no parent-pointer arrows; the
  lantern junction carries none (light alone speaks there, §3b).
- **A small closed box on a drawer floor** = end-of-word; **no ribbons anywhere** — a
  ribbon carries no meaning and is cut.
- **A checker-patterned chip** = a stored grid cell; **a wooden skirting strip** = the
  grid's bounds; a blocked cell is a maze panel rising from its tile — never a crate,
  never a missing or drained tile (Mr. Null's sightline).
- **Emptiness** is always the bare slot (§6 emptiness law) — never static, dark, roped,
  boarded or glowing; no sentinel object stands at a run's end.
- **Surfaces:** a flat tray of set tiles is the string output; a second surface holding
  items in arrival order is the result list; a single piece on the design machine's
  delivery lip is a returned value; a basket is only ever a returned subproblem value
  (`minion-basket`, Badger's tunnel ends).
- **Vessels:** the graduated vessel is the running-total family only — in hand, one at
  each end of the run, or a row of one jar per bin (§3.3); jars within a DP-direction
  performer's reach are the memo or tabulation table (§6).
- **Inference kits (§3.7):** the carrier dog's fitted tray holds completed keyed answers,
  never a basket, jar, accumulator or minion's returned result. Two integral grips on one
  continuous soft object show aliasing; a retained fitted mold shows a restoration
  checkpoint. Their relationship, not a tray, grip or mold alone, supplies meaning.

### 3.6 Paste Blocks — verbatim render text

§12 pastes these unedited: (a) one block per owner, (b) one per human, (c) one per beacon.
Each is render text only — look, props, body shape; no verb, no technique, no face — and
begins its `[OWNER]` / `[CAST]` / `[BEACON]` block (§13 Canon law). Where the model accepts
reference images, the character sheet (front + profile) accompanies the block (§12).
Costume text here is costume, never caption (§1.3). Proportions are "stop-motion puppet chibi" unless a
beacon's proportion spec overrides them for its performer alone.

**(a) Owners** (≤45 words each):

- **BADGER:** Badger the miner — stocky badger, black-and-white striped face, yellow hard
  hat with a round headlamp, brown canvas overalls over grey fur, short pickaxe, small paws,
  big flat feet; stop-motion puppet chibi proportions; no other light on him.
- **GIGABYTE:** Gigabyte — chubby teal lizard-dinosaur, purple spines down the back, green
  glowing belly plate with a faint falling-dot pattern (no glyphs, no static, a soft
  self-glow that lights nothing), short arms, thick tail, crescent eyes; stop-motion puppet chibi
  proportions.
- **BUFFER:** Buffer — green tortoise, round glasses, grey cap reading "BUFFERING…",
  patterned shell, deliberate hands; stop-motion puppet chibi proportions.
- **MR. NULL:** Mr. Null — a child-sized, child-shaped flat cut-out silhouette standing
  upright, hard-edged, zero shading, filled edge to edge with coarse high-contrast
  black-and-white TV static; two small blank white square eyes; no mouth, no hand detail,
  no shadow of his own; a plain pale wall behind him.

**(b) Humans** (≤30 words each; look only):

- **PROF. QUEST:** Prof. Quest — white-haired explorer, goggles on the forehead, giant
  backpack, khaki expedition jacket, sturdy boots; round face, lined eyes; stop-motion puppet chibi
  proportions.
- **H:** H — the tallest human in the cast, tall dad build, navy shirt, gold star badge on
  a chain, short dark hair; stop-motion puppet chibi proportions, taller than every other human.
- **NESS:** Ness — teen detective, long dark curls, black jacket, gold badge on the lapel;
  lean frame; stop-motion puppet chibi proportions.
- **TYA:** Tya — small girl, high ponytail, pink hoodie open over a tee printed with a
  single letter T; round face, big dark eyes; the smallest frame; stop-motion puppet chibi proportions.
- **LEO:** Leo — eight-year-old boy, huge round glasses, olive jacket, oversized boots;
  small frame; stop-motion puppet chibi proportions.
- **BEN:** Ben — big kid, navy hoodie with a badge, warm grin, pink frosted donut held in
  one hand; broad frame; stop-motion puppet chibi proportions.
- **LINK:** Link — boy with goggles up on his hair, green jacket, short lengths of chain
  clipped at his belt (in both hands only in linked-list rooms); stop-motion puppet chibi proportions.
- **BRUNO:** Bruno — bald muscular man, full beard, black tee printed "UNO"; the biggest
  frame; stop-motion puppet chibi proportions.
- **DEX:** Dex — boy wizard, wild purple hair, long rune-covered coat; stop-motion puppet chibi
  proportions.

**(c) Beacons** (≤30 words each; exclusive props and body shape only — the `[BEACON]` block
adds one action clause and one face tell, §12):

| `id`                 | Paste block                                                                                                                                                                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `big-head`           | choose one: top-down — head 3× chin-to-sole body over a 50%-reduced pencil-thin body; bottom-up — face/chest 50% scale and waist-to-sole 3× waist-to-crown; never combine; canon identity, hands and feet                           |
| `rolled-sheet`       | bottom-up face/chest at 50% scale, waist-to-sole 3× waist-to-crown; compact-upper-sized clipboard with one sheet/two marks; torn blank pages at the boot; no retained table                                                        |
| `greedy-grab`        | a graded horizontal row of objects (size or front position), one item already in one closed hand, a visible gap where it stood, the rest untouched                                                                                   |
| `minions`            | the main human full-size, arms out at waist height palms up; at most three uniformly shrunk copies (same costume, hair), head-tops at the main human's waist, on the floor, not overlapping                                          |
| `minion-basket`      | a shrunk copy of the main human, a basket held out in both hands at arm's length, chin up, mid-stride toward the main human                                                                                                          |
| `sad-return`         | a single figure walking back along a straight out-and-back pair of footprints, both palms turned out and empty, head down                                                                                                            |
| `barrier`            | a striped bar or sawhorse across one branch mouth at floor level at a fork, an open sibling branch beside it, dark unmarked ground beyond                                                                                            |
| `gear-nest`          | inside a real working clock, lift, or press with its panel off: meshed exposed gears, each driving one or two visibly smaller identical ones, the smallest solid and stamped 1; untouched, not on a bench                            |
| `family-table`       | two visibly different tables butted with a seam, one cluster of objects per table, a single larger chair at the head, no one seated; one hand flat on each table                                                                     |
| `shortest-rope`      | separate tables, ropes of visibly different lengths on the floor between them, the shortest tied taut, one slack rope dropped; one knee down, fingers pinching two ropes                                                             |
| `re-link`            | chains across the ceiling, each link clipped to its next (both ways only when the spec says doubly); both hands on one live link under them                                                                                          |
| `booking-board`      | a plain wooden wall board of ledges and shallow vertical grooves, smooth coloured slats along the ledges, a vertical brass rod in the grooves, one brass key with a round blank tag on a hook at each row's end; no writing anywhere |
| `tile-march`         | a bold checkerboard floor; tiles behind the walker flipped to the opposite shade with a crisp boundary at the trailing heel, tiles ahead untouched; mid-stride                                                                       |
| `looping-footprints` | a closed ring of one walker's footprints on the floor, the walker stopped on it, the fresh print landing inside an older one                                                                                                         |
| `two-walkers`        | two walkers on one looping path, the rear one's prints twice as far apart as the front one's, about to land in the front walker's print                                                                                              |
| `lamp-carrier`       | a lamp held up at shoulder height against open space at a junction of corridors of different lengths, each with its own lamp                                                                                                         |
| `sliding-window`     | a glassless rectangular wooden frame as tall as a letter tile, spanning three to five tiles, standing upright on the tile rail; one hand flat on each upright                                                                        |
| `two-windows`        | two glassless one-tile-wide wooden frames, one standing on each of two parallel tile rails, untouched tiles around them, no hand on either                                                                                           |
| `long-arms`          | arms at least three times canon length, elbows locked, horizontal at shoulder height, sleeves stretched to match, one hand flat on each end object; torso and legs canon; span wider than the figure is tall                         |
| `too-hot-too-cold`   | a narrowing place (sliding partitions or stacked grooves closing off visibly half); at the exact middle of what remains, the tested thing with steam or frost on it; one bare hand on it                                             |
| `split-staircase`    | a stairwell whose staircase splits in two at each landing, at most three landings visible; at a landing, one boot on one flight, the other flight dark, roped, or folded flat; a flat palm toward it                                 |
| `taller-arrival`     | canonical Tya, Dex and Ness in a receding height-ordered row, exact face, hair, costume and palette; canonical H strides in at the near end while shorter lineup members step a half-pace aside; no generic figure or repeated identity |
| `shelf-rank`         | a trophy shelf in visible size order, the watched extreme in the top slot, a bin below (or an output row beside it); one hand lifting a trophy into or off the shelf, the other nudging the next                                     |
| `shuffled-deck`      | a face-down deck as big as a loaf of bread, fanned in an arc so every back shows, in one hand; one card held high at full arm's length, head turned fully away                                                                       |
| `height-lineup`      | 2–3 distinct canonical humans chosen from Tya, Dex, Ness and H, exact face, hair, costume and palette, in one straight row by height, shortest at screen-right and increasing toward screen-left, also receding toward the light; no anonymous avatar, grey coverall figure, mannequin or repeated identity |
| `chalk-pair`         | a chest-high board: object A, a chalk arrow, the visibly transformed A′, spanning a table top; chalk in a raised hand                                                                                                                |
| `byte-switches`      | exactly eight identical hand-sized toggle levers in one horizontal row at shoulder height on a plain wall, some up, some down; one finger on one                                                                                     |
| `magnifying-glass`   | a dinner-plate-sized magnifying glass an inch from one structure detail mid-operation (a tag on its one hook, the top plate lifted), a brush in the other hand                                                                       |
| `open-machine`       | a workshop bench with a machine on it, panel off, miniature hooks, a plate tower, a rope-line, bins, or a miniature chain inside; both wrists deep in the opening; no gears                                                          |
| `null-doorway`       | an open door frame standing on one straight line of drained, patternless tiles from the candidate tile; Mr. Null (block (a)) filling it; no other static anywhere                                                                    |

---

### 3.7 Inference cues — a visible cause, one useful consequence

An inference cue makes the learner complete a short thought: **what I see → what must
have happened → what the code does**. Use at most two inference steps and one consequence.
The joke comes from a recognizable situation made absurdly clear, such as waiting so long
that the same detective has aged, or a dog producing the answer before anyone repeats the
work. No pun, species stereotype, costume label, subtle eye movement or cultural gesture
may supply a missing step.

**Scope.** These 26 contracts are independent of the cast and image provider. Their ids
and field values below are canonical; the cipher, quizzes, prompts and asset manifest are
derived from them. A named performer is a concrete example, never the meaning. Every new
cue must include every field in its table, a render asset, an evidence-based contrast
question and an integration check before it is offered to learners. The `prompt` field
creates a **standalone 4:3 rule-study card**, not a problem room: it isolates the
relationship and does not invent a catalog problem, rug, runtime danger, route or impossible
turn. Problem-room plates retain §9's 16:9 format and every ordinary room requirement.
In a rule-card quiz the isolated cue image is the question stimulus; the explanation and
correct consequence stay hidden until the learner attempts an answer. This does not
change §15's full-room recall rule, where the complete room plate is the reveal.
An event-specific visible effect (§1.8) is the resulting state of an action already
pictured in the room, not an extra optional §3.7 inference cue or a second code
consequence. It must agree with the reference trace and does not require a human pair.

**Field responsibilities.** `observation` describes visible evidence without revealing
the quiz answer; `inference` names its one/two-step consequence. `guard` is a compact
visual collision check of at most 25 words for the room prompt. The full technical
limits stay in `when` and `code`, and the contrastive explanation stays in `nearMiss`
and `nearMissRequires`; shortening the render guard never relaxes those requirements.
The complete room block still obeys its 80-word cap, including any additional canonical
participant and face. Author a concise complete proof; never truncate it to fit.

**Quiz curation.** One question should test one distinct rule or code consequence.
Alternate art for the same rule is supporting evidence, not an automatic second question.
State and tone illustrations support the main cue; they earn a separate quiz
question only when they teach a distinct code consequence. A bespoke quiz scene
may carry the beacon or setting rule without duplicating its cipher crop.
Place easily confused rules together on a two-question spread when both are taught:
for example, the two opposite monotonic-stack pop conditions, finished order versus
active sorting, or shortest path from a source versus cheapest edge in a network.
Each prompt, accessible description and explanation must describe evidence actually
visible in the displayed crop. If an asset shows a different cast, direction, object,
or action, repair the art or narrow the claim; an explanation cannot invent missing
evidence. Preserve published question ids when regrouping so saved answers remain valid.

**Room composition.** An inference cue is optional, recorded in `inferences`, and limited
to one per room. It supports the already-selected anchor; all fired owners and beacons
remain complete. The relationship must be visible beside the anchor's existing action,
never a second scene or a simultaneous extra task. If a cue restates a modifier without
adding its named relationship, omit it. If its evidence exceeds the room's density or
attention budget, leave it for the standalone rule-study card and recall explanation;
never hide half its proof or drop a required owner. These cues do not enter §4's anchor
ladder and cannot trigger its fourth-character overflow.

**Inference has a body.** When a §3.7 relationship fires in a full room, show its
cause and consequence in physical contact, changed position, or shared object state.
The participant's gaze, head angle, shoulders, hands and weight must direct attention
to that evidence. Choose one context-supported face state (joy, worry, sadness,
surprise, frustration or calm focus) per visible body. A happy face alone cannot mean
reuse, and a sad face alone cannot mean failure; the objects prove the inference and
the face makes its consequence memorable. The room's one oddity reaction remains
distinct from working/state faces (§8a). Environmental danger may alter stance
slightly, but it cannot steal the reaction from the algorithm's oddity.

**Counting and identity.** Each live human participant counts as a character and element,
including an inference-only participant. An inference may involve at most three live
humans, and the whole room's owner-plus-human character cap still applies; cache-carrier
allows at most two humans plus its dog, while aged-wait has exactly one live human.
Record every proof prop and participant in a named density ledger, charge new furniture
and separate DATA groups explicitly, and never hide added objects in a vague "scene"
count. Record all humans in `cast`; each has one
working/state recipe or the room's one reaction. The uncostumed carrier dog counts as one
character and element including its fitted tray; the completed contents cost one DATA
element, making two elements before the requester. A separate request group still counts
separately. It is a helper animal, **not a fifth
technique owner**, never a replacement for Badger, Gigabyte or Buffer, and never appears
without the complete `cache-carrier` relationship. No other new animal is authorized by
this exception. The `aged-wait` photograph is one extra element, no live character, no
string, no frame, no graph-node flip. It may depict the starring human because the
same-person comparison is the evidence. The live body's face structure, hairstyle,
costume, accessories, height and beacon proportions remain recognizable; only explicit
age cues change. No age variation applies to owners, minions or people-as-data, and Ben
always keeps his donut. The photograph is an exception to the `big-head` row's
ban on a second copy: no second live body is allowed for age comparison. The scoped
array-dimension copies in §3.4 are the other exception. Likewise a human in a
`two-windows` room may be an explicitly recorded inference participant, never idle.

**Proof and humor.** The observation must carry the implication without its caption.
`nearMiss` is the tempting wrong explanation; `nearMissRequires` names the visible proof
that would make that explanation valid and is missing here. Cover names and text, use
grayscale, swap the free human, and mirror the scene: the inference must survive. Test the
relationship at card size; if it needs facial wrinkles, tiny labels or an unseen animation
frame, enlarge the evidence or reject it. Humor sharpens the consequence, not the person's
age, body, intelligence or worth. Aging represents an exaggerated interval, never a claim
about a real person's age or ability.

#### Aged wait

| Field | Value |
| --- | --- |
| id | aged-wait |
| name | Aged wait |
| meaning | a large elapsed interval during the pictured work or wait |
| observation | A silver-curled detective rests her chin on her hand beside an unfinished wooden toy horse with two legs attached and the remaining legs on the bench. One large unframed print shows the same detective with younger dark curls, the same black jacket and gold badge, the same pose and the same unfinished horse. |
| inference | the photograph and person are the same worker at two moments; a long interval has passed while this task remains unfinished. |
| hops | 2 |
| code | Read an elapsed-work or waiting interval from the reference trace; elapsed = finished_at - started_at only when those measurements are supplied. |
| when | Elapsed work or waiting is part of the explanation and the reference scenario supplies a start and later state; use the age gap as qualitative exaggeration. Authoring limits: Age alone encodes nothing. Match the same person and task at both moments; never infer seconds, biological age, difficulty, space use, or a Big-O class. The room danger remains the sole asymptotic channel. The photograph is unframed and unstrung, never a graph node, cameo, minion or second live copy. |
| guard | Match the same person, pose and unfinished task at both ages; an unframed photo proves elapsed time, never Big-O. |
| budget | One existing human plus one photograph element; the unfinished task uses the existing DATA group. The comparison cannot replace the room danger or expand the seven-element cap. |
| prompt | handcrafted 1:12 miniature diorama stop-motion still, 4:3, deep focus, warm human-scale workshop, one soft light. Ness the teen detective has long dark curls, a black jacket and a gold lapel badge. Show one visibly older version of that same Ness with silver curls, wrinkles and the identical recognizable face, hairstyle silhouette and costume. She rests her chin on her hand with an amused patient closed smile beside an unfinished wooden toy horse: two legs attached, the remaining legs on the bench. One large unframed upright photo shows younger dark-haired Ness in the SAME pose with the SAME unfinished horse. The absurdly unchanged work makes the long delay funny. No text, numerals, clocks, diagrams, extra live characters or extra pictures. |
| question | What does the matching younger photograph add to the unfinished scene? |
| hint | Match the face, curls, badge and task in both places, then compare what changed. |
| nearMiss | The algorithm's Big-O complexity |
| nearMissRequires | evidence of how work grows across different input sizes; one person's before-and-after interval contains no such comparison |

#### Cache carrier

| Field | Value |
| --- | --- |
| id | cache-carrier |
| name | Cache carrier |
| meaning | retrieval of a completed saved answer for the same request instead of computing it again |
| observation | An uncostumed floppy-eared golden dog carries a shallow fitted tray with several completed clay pieces in differently shaped recesses. Ness holds an empty scalloped mold toward it; the dog's nose is already under the one finished scalloped piece that fits, while the unused lump and shaping tool stay untouched beside her. |
| inference | this exact request matches a finished answer already carried; retrieve that answer and skip the work. |
| hops | 2 |
| code | if key in cache: return cache[key]; otherwise compute, save cache[key] = result, then return result. |
| when | The reference solution reuses a completed result keyed by the same input or state. Top-down DP still requires its big-head beacon; general caching does not become DP. Authoring limits: Show the matching request, completed answer and untouched recomputation together. Carrying arbitrary goods proves transport only. No basket, graduated vessel, owner costume, human minion or unfinished job; the fitted tray is not a DP table by itself. Cache expiry, eviction and cache-miss behavior require their own evidence. |
| guard | Show an exact matching request, a finished saved answer and untouched recomputation; a generic load proves only transport. |
| budget | The helper dog costs one character and one element including its fitted tray; its completed answers cost one DATA element, total two before the requester. Reuse an existing requester; a separate request group counts if not part of the existing work. |
| prompt | handcrafted 1:12 miniature diorama stop-motion still, 4:3, deep focus, warm workshop, one soft light. Canonical Ness, teen detective with long dark curls, black jacket and gold lapel badge, holds an empty scalloped clay mold in one hand. An uncostumed floppy-eared golden dog presents a shallow fitted back tray with three finished clay shapes in separate matching recesses. Its nose nudges the exact scalloped piece toward her matching mold. Untouched clay and an unused shaping tool sit beside her. Her knowing closed smile and the dog's eager whole-body lean make the ready answer funny. No basket, jars, labels, text, numbers, arrows, extra animals or extra pictures. |
| question | Why can the detective leave the clay and tool untouched? |
| hint | Compare her empty shape with the finished pieces already on the dog's tray. |
| nearMiss | Transport of unrelated objects |
| nearMissRequires | a load unrelated to the request; here the exact request-to-answer match and untouched recomputation show why this particular saved piece is returned |

#### Shared result

| Field | Value |
| --- | --- |
| id | shared-result |
| name | Shared result |
| meaning | coalescing matching simultaneous requests into one in-progress computation |
| observation | Tya and Ben offer two identical empty scalloped molds at the same bench. Both molds point toward one half-shaped scalloped clay piece beneath one lowered press. A second unused press position is completely bare; both people lean expectantly toward the same unfinished piece, and Ben's other hand still holds his donut. |
| inference | two matching requests are waiting on one unfinished job; they share its eventual result instead of starting the job twice. |
| hops | 2 |
| code | if key in pending: await pending[key]; otherwise register exactly one task with the reference's concurrency-safe mechanism, let matching callers await it, and remove that same entry in guaranteed cleanup after success or failure. |
| when | The reference design deduplicates overlapping work by key, such as an in-flight request or promise registry. Authoring limits: Both matching requests and exactly one visibly unfinished job must be present. A finished stored answer is cache-carrier; two people touching one object is shared-handle. No claim of result copying, caching after completion, cancellation safety or cross-process coordination without reference-code evidence. |
| guard | Two matching requests converge on exactly one unfinished job; a completed spare answer would mean cache retrieval instead. |
| budget | Two canonical human participants count as two characters and elements; the molds and their one matching workpiece form one DATA group. The bench or press must belong to the existing setting. |
| prompt | handcrafted 1:12 miniature diorama stop-motion still, 4:3, deep focus, friendly clay workshop, one soft light. Canonical Tya, small girl with high ponytail and pink hoodie over a T tee, and canonical Ben, broad kid in navy hoodie with badge and pink donut always in one hand, each offer one identical empty scalloped mold. Both molds converge on ONE half-shaped scalloped clay piece beneath ONE plain press, visibly unfinished. An adjacent unused work position is bare. Their eager forward leans and nearly touching noses make the shared anticipation funny; Ben keeps his donut in his other hand. No completed spare answer, duplicate job, gears, arrows, labels or readable text beyond canonical costume text. |
| question | Why are both people watching the same unfinished piece? |
| hint | Count the matching molds first, then count the jobs actually underway. |
| nearMiss | Retrieval of an already completed cached answer |
| nearMissRequires | a finished saved answer already available; this piece is still visibly unfinished and both callers are waiting |

#### Lazy work

| Field | Value |
| --- | --- |
| id | lazy-work |
| name | Lazy work |
| meaning | computation begun only when its value is first requested |
| observation | Ben rests at a clean clay bench with untouched lumps and unused molds. Tya's outstretched hand brings one empty star-shaped mold into his free hand; only the matching lump beneath that hand is newly pressed, while every unrequested lump remains smooth. His other hand still holds his donut. |
| inference | the arriving request is what starts this work; the unrequested work has not been done. |
| hops | 1 |
| code | Store a thunk or uninitialized slot; on first demand, evaluate the requested value. Retain it only if the reference also specifies caching. |
| when | The reference uses lazy evaluation, a generator's next demand, or initialization on first use. Authoring limits: The request must physically initiate the first operation beside untouched work. Sleepiness or a person waiting alone proves nothing. This is not automatic memoization, a queued job already underway, or segment-tree lazy propagation; that existing technique keeps lazy-switch. |
| guard | The arriving request initiates the first physical change beside untouched work; waiting alone or an already-running job cannot prove this. |
| budget | Ben and the requester count as two characters and elements; request mold and untouched work are one DATA group. Reuse an existing bench and tool; no separate waiting tableau. |
| prompt | handcrafted 1:12 miniature diorama stop-motion still, 4:3, deep focus, warm clay workshop, one soft light. Canonical Ben, broad kid in navy hoodie with badge, keeps a pink donut in one hand at a clean bench of untouched smooth clay lumps. Canonical Tya, high ponytail, pink hoodie over T tee, has just placed one empty star mold into his free hand. Freeze the contact that starts the FIRST press into the one matching lump; every other lump remains smooth and every unused tool pristine. Ben's relaxed half-lidded closed smile and Tya's eager forward lean make his last-moment start funny. No finished stock, sleeping worker, gears, clocks, labels or text beyond canonical costume text. |
| question | What finally starts the work on this one piece? |
| hint | Follow the arriving hand to the first changed lump and compare the untouched neighbors. |
| nearMiss | A job already running before anyone asked |
| nearMissRequires | progress predating the request; here the request makes the first contact with an otherwise untouched setup |

#### Shared handle

| Field | Value |
| --- | --- |
| id | shared-handle |
| name | Shared handle |
| meaning | two references aliasing one mutable object, so a mutation is visible through both |
| observation | Tya and Ben each grip a different broad handle molded into one continuous squishy clay ring. Tya's pull stretches the same ring all the way to Ben's handle; the unbroken material and one distinctive scalloped dent are visible between them. Ben keeps his donut safely in his other hand and leans back from the stretch. |
| inference | both handles belong to the same object; changing it through one handle changes what the other holder sees. |
| hops | 2 |
| code | b = a; mutate a; b observes the same mutation because a and b refer to one object. |
| when | Object identity, references, shared mutable state or a shallow-copy pitfall is part of the reference explanation. Authoring limits: Show one continuous object with two attachment points, not two lookalike copies or a cord tying different objects. Handles are physical grips, never pointer arrows. No claim about threads, locks, ownership transfer, returned promises or deep-copy semantics beyond the shared object actually shown. |
| guard | Both handles belong to one continuous mutable body; two separate lookalikes or a connecting rope do not prove aliasing. |
| budget | Two existing human participants cost two characters and elements; the single object and its integral handles are one DATA group. No duplicate bodies or additional prop vocabulary. |
| prompt | handcrafted 1:12 miniature diorama stop-motion still, 4:3, deep focus, bright human-scale workshop, one soft light. Canonical Tya with high ponytail and pink hoodie over T tee grips one broad handle of ONE continuous squishy clay ring. Canonical Ben, broad kid in navy hoodie with badge, grips its other integral handle with his free hand and keeps his pink donut in the other. Tya's one pull comically stretches the same visible unbroken ring into Ben's grip; one scalloped dent stays visible on the shared material. Tya looks intent; Ben leans back, mouth open toward the stretching ring. No second ring, ropes, arrows, gears, labels or text beyond canonical costume text. |
| question | Why does the pull reach the other person's grip immediately? |
| hint | Trace the material between the two handles without lifting your eyes from it. |
| nearMiss | Two independent copies |
| nearMissRequires | two separate objects with no shared material; this scene shows a single continuous body joining both grips |

#### Undo checkpoint

| Field | Value |
| --- | --- |
| id | undo-checkpoint |
| name | Undo checkpoint |
| meaning | restoration of the recorded state that existed before a trial change |
| observation | Ness presses one bent clay star back into a retained fitted mold with a matching scalloped point. A broad thumb-sized dent identifies the same altered star. A discarded bending jig beside it follows the star's trial bend; the reseated part has recovered its earlier contour, and the remaining bent point is next. |
| inference | the fitted mold preserves the earlier state; reseating the same altered piece restores that checkpoint after the trial. |
| hops | 2 |
| code | before = snapshot(state); try the change; on rollback restore state from before, including every field the trial changed. |
| when | The reference saves and restores state around an attempted change, such as rollback or a backtracking checkpoint. Authoring limits: The unchanged mold must visibly preserve the distinctive prior shape and the same altered piece must return to it. General repair or a new lookalike piece is not rollback. Existing sad-return still names a failed branch; this cue adds the recorded state needed to restore it, never another set of footprints. Do not imply that returning an object to its location restores hidden data. |
| guard | The same distinctive altered piece re-enters its unchanged prior-state mold; a new replacement or merely returning to a location fails. |
| budget | One existing human plus the altered piece as DATA; a separate retained mold costs one element if not already part of the setting. The trial jig belongs to the same staged DATA group. |
| prompt | handcrafted 1:12 miniature diorama stop-motion still, 4:3, deep focus, warm clay workshop, one soft light. Canonical Ness, teen detective with long dark curls, black jacket and gold lapel badge, presses ONE bent soft clay star back into its unchanged fitted mold. Show a large scalloped point matching the mold's contour and a broad thumb-sized dent identifying the same altered star. One reseated side has regained the mold's original contour; the final bent point is still outside. A discarded bending jig beside them visibly matches the attempted bend. Ness holds a closed relieved smile, shoulders relaxing as the stubborn point comically resists. No second star, new replacement, footprints, gears, labels, text or arrows. |
| question | What lets the detective recover the shape from before the bend? |
| hint | Compare the unchanged recess, its distinctive scalloped point, and the part being reseated. |
| nearMiss | Replacement with a newly made lookalike |
| nearMissRequires | a second newly made piece while the altered original stays separate; here the same distinctive bent piece is reseated in its unchanged prior-state mold |

#### Stale answer

| Field | Value |
| --- | --- |
| id | stale-answer |
| name | Stale answer |
| meaning | a previously saved answer invalidated by a changed dependency or request state |
| observation | Ness holds a finished clay star above a now-widened hinged mold. The removed inner collar still fits that star exactly; its open catches and the larger exposed recess show the mold's change. The saved star leaves a broad visible gap in the new recess. |
| inference | the saved star fitted the previous mold; after the mold changed, that answer no longer satisfies the current request. |
| hops | 2 |
| code | Associate the cached result with its dependency revision; reuse it only when that revision still matches, otherwise invalidate it and recompute for the current state. |
| when | The reference changes data on which a cached result depends, or explicitly versions a request whose earlier answer is no longer valid. Authoring limits: Show former compatibility and present mismatch together. A random wrong piece is not a stale answer; age or dust alone is not expiry. Unlike cache-carrier the stored result cannot satisfy this request. A changed dependency invalidates only the results that depend on it; do not imply that every edit clears every cache. |
| guard | Show the saved piece fitting the removed old contour but mismatching the changed request; age alone proves no invalidation. |
| budget | One existing human; the changed mold, removed fitted collar and saved star form one relationship DATA group. The bench is existing setting furniture. No second live copy or photograph. |
| prompt | handcrafted 1:12 miniature diorama stop-motion still, 4:3, deep focus, warm human-scale clay workshop, one soft light. Canonical Ness, teen detective with long dark curls, black jacket and gold lapel badge, holds a finished clay star over a much larger star recess in a hinged mold. A removed inner collar beside it fits the small saved star EXACTLY; its open catches and the exposed outer recess make the expansion unmistakable. A broad empty gap surrounds the old star above the new mold. Ness has raised brows, a flattened closed mouth, shoulders drawn back and weight on her rear foot, staring at the absurdly undersized answer. Keep all three contours large and unobscured. No text, numerals, arrows, clocks, extra people or diagrams. |
| question | Why can this saved star no longer answer the current request? |
| hint | Compare the star first with the removed inner collar, then with the expanded recess. |
| nearMiss | A valid cached answer ready to reuse |
| nearMissRequires | a stored result that still fits the current request; this star fits only the removed earlier contour |

#### Circular wait

| Field | Value |
| --- | --- |
| id | circular-wait |
| name | Circular wait |
| meaning | deadlock caused by each blocked worker holding a resource that the other needs |
| observation | Ness grips the only wooden mallet while her cloth-cutting task needs Bruno's shears. Bruno grips those shears while his raised peg needs Ness's mallet. Each free hand reaches for the other's still-clenched tool; both unfinished tasks remain within reach on their shared bench. |
| inference | each worker keeps the resource needed by the other and waits for the other's resource; neither task can advance while both keep holding. |
| hops | 2 |
| code | Worker A holds resource X and waits for Y while worker B holds Y and waits for X; with exclusive resources and no release or preemption, both remain blocked. |
| when | The reference trace actually contains exclusive resource ownership and a closed wait cycle, rather than ordinary contention or a merely slow task. Authoring limits: Both held resources, both pending needs and both refused releases must be visible. One busy tool with one waiter is exclusive-access, not deadlock. This cue identifies a blocking cycle; it does not choose an unshown remedy, prove general deadlock freedom, or encode Floyd cycle detection. No circular footprints, chains or pointer arrows. |
| guard | Show both exclusive tools held, both opposite tools needed, both tasks unfinished, and neither grip releasing; one holder plus a waiter is insufficient. |
| budget | Exactly two necessary human participants cost two characters and elements; their two tools and visibly unfinished tasks form one relationship DATA group on existing furniture. A third existing participant is permitted only with a defined evidence role. |
| prompt | handcrafted 1:12 miniature diorama stop-motion still, 4:3, deep focus, warm workshop, one soft light. Canonical Ness, dark curls, black jacket, gold badge, firmly grips the ONLY wooden mallet; directly before her is cloth with one broad unfinished cut. Canonical Bruno, bald muscular man with beard and black UNO tee, firmly grips the ONLY blunt shears; directly before him is a wooden peg visibly protruding from its hole. Ness's free open hand reaches toward his shears while Bruno's free open hand reaches toward her mallet. Both tool-holding fists stay stubbornly closed and far apart, neither tool touches a task. Both lean forward with pinched brows and closed flat mouths, eyes on the unavailable tool. Show both tasks clearly. No chains, clocks, footprints, arrows, extra tools or text beyond canonical costume text. |
| question | Why can neither worker finish even though both necessary tools are here? |
| hint | Follow what each fist holds, then what that person's other hand is waiting for. |
| nearMiss | Ordinary waiting for one shared tool |
| nearMissRequires | one holder able to finish and release the resource; here each holder also waits on the other, completing the blocking cycle |

#### Producer backpressure

| Field | Value |
| --- | --- |
| id | producer-backpressure |
| name | Producer backpressure |
| meaning | a producer pauses when bounded capacity is full until a consumer frees space |
| observation | Tya braces with one parcel held outside a shallow rack whose three fitted delivery spaces are all occupied. Bruno grips an existing parcel to remove it, but it still occupies its space; no parcel lies discarded and no extra space is available. |
| inference | there is no room to accept the next parcel; the producer must wait for the consumer to free capacity. |
| hops | 2 |
| code | When the bounded buffer is full, await available capacity before accepting the next item; resume after a consumer removes one. |
| when | The reference uses a bounded queue, stream demand or another explicit flow-control mechanism that slows production when downstream capacity is exhausted. Authoring limits: Show full finite capacity, the retained next item and a consumer able to release a slot. Mere slowness is aged-wait, mutual waiting is circular-wait, and overflowing or discarding items is a different policy. This cue does not assert FIFO, fairness, durability or zero total upstream allocation. No barred branch mouth or boarded door. |
| guard | All finite slots remain occupied, the next item stays held, and a consumer can free a slot; no discarding or mutual wait. |
| budget | Two existing humans are required; the parcels are one DATA group and the shallow rack must reuse the room's existing capacity-bearing furniture or cost one added element. |
| prompt | handcrafted 1:12 miniature diorama stop-motion still, 4:3, deep focus, small warm parcel workshop, one soft light. Canonical Tya, high ponytail and pink hoodie over T tee, holds the NEXT plain parcel firmly outside a shallow wooden rack with exactly three snug spaces, ALL three occupied. Canonical Bruno, bald bearded muscular man in black UNO tee, grips one occupied parcel from the other side to remove it; freeze before it clears its space. Tya leans backward under her held parcel, brows pinched and mouth closed, eyes on the full rack; Bruno plants his feet and looks at the parcel he is pulling with level brows and closed lips. All four parcels remain supported, no spills or discarded parcels. Make finite capacity obvious. No arrows, timers, gears or readable text beyond canonical costume text. |
| question | What must happen before the waiting parcel can be accepted? |
| hint | Count the usable spaces and see whether any of them is actually empty. |
| nearMiss | Dropping excess work when the buffer fills |
| nearMissRequires | an item being rejected or discarded; the producer instead retains the next parcel and waits for a consumer to free space |

#### Idempotent press

| Field | Value |
| --- | --- |
| id | idempotent-press |
| name | Idempotent press |
| meaning | repeating the same operation leaves the state unchanged after its first successful application |
| observation | Bruno presses a broad star stamp back into its already complete hardened star impression. The stamp fits the visible finished contour exactly and its flat shoulders rest against the slab; the slab neither gains another mark nor moves deeper. |
| inference | the requested shape is already fully established; applying the same press again preserves that result. |
| hops | 2 |
| code | For the same operation and relevant state, applying f twice has the same effect as applying it once: f(f(state)) = f(state). |
| when | The reference specifies a state-setting operation or deduplicated request whose repetition has the same observable effect under its stated conditions. Authoring limits: Show an already complete matching result, a repeated operation and no accumulating change. Do not equate idempotence with purity, exactly-once execution, an unchanged return value, or immunity to different requests and external side effects. A fixed capacity limit alone is saturated-bound; here the completed result matches this exact operation. |
| guard | The same stamp fits one already-complete impression without deepening or adding marks; a generic hard limit alone is insufficient. |
| budget | One existing human and one DATA group containing the stamped slab and its matching stamp; no duplicate person or before-and-after picture. |
| prompt | handcrafted 1:12 miniature diorama stop-motion still, 4:3, deep focus, warm craft workshop, one soft light. Canonical Bruno, bald muscular man, beard, black UNO tee, comically leans his weight onto a plain hand stamp whose broad star die is seated in an ALREADY complete hardened star impression. Show the finished star contour all around the matching die, perfectly aligned, with the stamp's wide flat shoulders resting on the slab so the die cannot deepen it. The slab stays whole with exactly one crisp star impression and no new mark, crack or loose material. Bruno has level brows, half-lowered lids, a small closed smile and shoulders settled over both hands, gaze on the unchanged fit. No second impression, extra people, gears, arrows or text beyond canonical costume text. |
| question | What does pressing this exact finished impression again change? |
| hint | Look for any new mark, extra depth or changed contour after the same stamp fits again. |
| nearMiss | An operation that accumulates a new change on every repeat |
| nearMissRequires | another mark or additional deformation after the repeat; the same completed impression and fixed seating leave the result unchanged |

#### Independent copy

| Field | Value |
| --- | --- |
| id | independent-copy |
| name | Independent copy |
| meaning | changing one independently stored object leaves its separate copy unchanged |
| observation | Tya stretches one soft clay star by a point while a separate matching star stands intact beside it. A wide clear gap separates their material, and the untouched star retains the same distinctive scalloped point as the original shape. |
| inference | these are separate objects; the visible mutation affects only the one being held. |
| hops | 2 |
| code | Make a separate copy of the state shown; mutating the original does not mutate that copied state. |
| when | The reference contrasts separate object storage with aliasing, or deliberately copies the pictured mutable value before changing it. Authoring limits: The air gap, matching starting form and unchanged copy must be visible. shared-handle has one continuous mutable object. This scene proves independence only for the displayed state; it cannot prove that a shallow copy's nested references are independent or that every possible descendant was deeply copied. |
| guard | Show two separate matching objects with a clear air gap; only the held object changes, unlike one continuous shared body. |
| budget | One existing human; both clay objects form one comparison DATA group. Their separation must remain visible without another workstation or participant. |
| prompt | handcrafted 1:12 miniature diorama stop-motion still, 4:3, deep focus, warm clay workshop, one soft light. Canonical Tya, small girl with high ponytail and pink hoodie over T tee, uses both hands to stretch ONE soft clay star by its scalloped point. Beside it, a SECOND matching clay star with the same distinctive scalloped point remains perfectly intact on the bench. Keep a wide, plainly visible air gap between the two objects; no material or handles join them. Tya's brows lift, her closed mouth curves slightly, head tilts toward the stubbornly unchanged second star, shoulders rotate toward it while hands hold only the first. The stretched and untouched silhouettes must read immediately. No cords, minions, third star, arrows or text beyond canonical costume text. |
| question | Why does the neighboring star keep its shape when the first is stretched? |
| hint | Trace whether any shared material connects the changed object to its neighbor. |
| nearMiss | Two references to the same mutable object |
| nearMissRequires | one shared body connecting both views or grips; here two distinct objects remain separated by open air |

#### Consumed token

| Field | Value |
| --- | --- |
| id | consumed-token |
| name | Consumed token |
| meaning | a permission that becomes unusable after one successful redemption |
| observation | Ness holds the two matching torn halves of a stiff wooden admission tab at a whole-tab-shaped entrance slot. The delivered clay prize already rests in the outlet below; neither separate half spans the slot's two widely spaced contact catches. |
| inference | the completed redemption consumed the tab's usable whole form; its remnants cannot authorize another redemption. |
| hops | 2 |
| code | Accept a token only while it is unspent, then consume it as part of successful redemption; later attempts with that token fail the unspent check. Use the reference's atomic mechanism when concurrent redemption is possible. |
| when | The reference implements a one-use capability, redemption code, nonce or permission whose spent state is checked on every attempt. Authoring limits: Show completed redemption, matching spent remnants and the unmet whole-token requirement. An ordinary reusable key or merely broken object is insufficient. This depicts the one-use contract, not the atomic mechanism, authentication strength, expiry or resistance to copied physical credentials. The tab is no hash-map numbered tag or booking-board brass key. |
| guard | Show a completed redemption, matching spent halves and a whole-token slot neither half can satisfy; an ordinary reusable key is insufficient. |
| budget | One existing human; the two token halves and delivered result form one relationship DATA group. The whole-tab slot and outlet belong to existing setting furniture or cost one mechanism element. |
| prompt | handcrafted 1:12 miniature diorama stop-motion still, 4:3, deep focus, warm human-scale workshop, one soft light. Canonical Ness, long dark curls, black jacket, gold lapel badge, holds two visibly matching jagged halves of ONE thick plain wooden tab, one half in each hand. In front of her, a whole-tab-shaped admission slot has two broad catches at opposite ends; neither separated half can bridge them. One completed clay prize already rests in the outlet below, showing the tab was redeemed. Ness's brows lift, mouth stays flat and closed, shoulders sink and gaze follows the useless halves toward the too-wide slot. Show the break and required whole shape large. No printed ticket, numbers, keys, arrows, coins, extra people or text. |
| question | Why can these pieces no longer authorize another prize? |
| hint | Match the torn edges, then compare either piece with the whole shape required by the slot. |
| nearMiss | A reusable permission that stays valid after use |
| nearMissRequires | an intact credential still satisfying the acceptance condition after redemption; these spent halves no longer meet it |

#### Pigeonhole overflow

| Field | Value |
| --- | --- |
| id | pigeonhole-overflow |
| name | Pigeonhole overflow |
| meaning | more items than exclusive slots make a one-item-per-slot placement impossible |
| observation | Ness and Bruno each fill one of exactly two narrow single-person chairs. Tya hovers in a half-squat between them, trying to sit, but there is no third chair or spare seat width. All three people and both occupied seats remain visible. |
| inference | three people need three exclusive seats but only two exist; at least one must remain unseated or share a slot. |
| hops | 2 |
| code | With n items and m slots, n > m rules out an injective assignment. If all n items are assigned anyway, at least one slot contains more than one item. |
| when | The reference uses a counting argument about finite slots, duplicate values, collisions or impossibility of distinct placement. Authoring limits: Count every item and every usable slot. This does not identify which pair collides or claim failure when sharing is allowed. The chairs are slots and these are three ordinary cast participants, not a height-sorted people-as-data lineup. No impossible fourth human may be added to accommodate an anchor or witness. |
| guard | Exactly three people face two occupied single-person chairs; every item and exclusive slot must be visible, with no hidden spare capacity. |
| budget | Exactly three distinct canonical humans use all three character slots and three elements; the two chairs are one capacity DATA group. This cue normally belongs on its standalone card; omit it from any room requiring another character. |
| prompt | handcrafted 1:12 miniature diorama stop-motion still, 4:3, deep focus, warm small sitting room, one soft light. Exactly THREE canonical humans and exactly TWO narrow single-person wooden chairs. Ness with dark curls, black jacket and gold badge completely occupies one chair; Bruno, bald bearded muscular man in black UNO tee, completely occupies the other. Tya, high ponytail and pink hoodie over T tee, hovers in an awkward half-squat in the small gap between the chairs, feet planted, arms braced outward without touching either person. Tya has raised brows and a small open mouth aimed at the absent seat; Ness and Bruno hold level brows and closed mouths, gazes on their fully occupied seats. Keep both chair silhouettes and every body unobscured. No extra seats, bench, height lineup, numerals, arrows or text beyond canonical costume text. |
| question | Can all three people each have their own seat here? |
| hint | Count people and count single-person seats, including whether either seat has spare capacity. |
| nearMiss | A distinct slot available for every item |
| nearMissRequires | at least three usable single-person slots or fewer people; this scene has three people and only two exclusive seats |

#### Signature collision

| Field | Value |
| --- | --- |
| id | signature-collision |
| name | Signature collision |
| meaning | equal lookup signatures do not establish equality of the underlying keys |
| observation | Leo opens two parcels with identical thick wrapping and the same large pressed scallop seal. One contains a banana and the other a small dumbbell; both same-looking exteriors remain unfolded beside their visibly different contents. |
| inference | the outside signatures match while the underlying objects differ; matching signatures alone cannot prove equality. |
| hops | 2 |
| code | When hash(a) = hash(b), still compare the actual keys with the reference equality rule before treating a and b as the same key. |
| when | The reference handles hash collisions or uses a non-unique fingerprint as a filter before exact equality checking. Authoring limits: Both identical signatures and genuinely different underlying keys must be visible. Different values stored under the same legitimate key are not a hash collision; here the revealed objects represent the keys being compared. No claim about cryptographic security, randomness or collision probability follows from this example. Duplicate twins alone encode the duplicate modifier, not this failed equivalence. |
| guard | Equal outer signatures reveal different underlying keys; unlike duplicate twins, the actual objects differ despite their matching wrappers. |
| budget | One existing human and one comparison DATA group containing the two wrappers and their revealed contents; no independent signature board or label. |
| prompt | handcrafted 1:12 miniature diorama stop-motion still, 4:3, deep focus, warm worktable, one soft light. Canonical Leo, eight-year-old with huge round glasses, olive jacket and oversized boots, has opened two plainly identical thick paper parcels. Each wrapper carries the SAME large embossed scalloped seal and stays spread around its contents. One reveals a banana and the other a small dumbbell, unmistakably different shapes; both wrappers and seals remain visible together. Leo holds one wrapper edge in each hand, head tilted between the mismatched contents, brows high, mouth flattened closed, shoulders pulled back and weight on his heels. Make the identical exteriors and unlike interiors equally prominent. No written addresses, numbers, arrows, extra parcels or people. |
| question | Why do these matching outer signatures still need a closer comparison? |
| hint | Compare the two seals, then compare the objects hidden beneath them. |
| nearMiss | Matching signatures guarantee equal keys |
| nearMissRequires | equality of the underlying keys under the actual comparison rule; their matching outer marks hide visibly different objects |

#### Local recompute

| Field | Value |
| --- | --- |
| id | local-recompute |
| name | Local recompute |
| meaning | recomputing the affected part while preserving unaffected valid results |
| observation | Ness replaces one charred muffin in a shallow serving tray with one fresh muffin. The removed burnt muffin sits directly beside its uniquely empty recess, while the other finished muffins remain untouched in their fitted places. |
| inference | only this result became unusable; replacing its affected part preserves the still-valid neighboring results. |
| hops | 2 |
| code | Mark the affected result and its dependency closure dirty, recompute those results, and retain unaffected results whose dependencies remain valid. |
| when | The reference explicitly tracks dependencies, patches a changed subresult, or performs incremental recomputation with known unaffected work. Authoring limits: Show one damaged result, its exact replacement site and preserved good results. A generic choice from a row is greedy-grab, and a total rebuild is not local recomputation. The picture does not prove that arbitrary neighbors are independent: the reference must justify the affected dependency closure. Never promise every update touches only one cell. |
| guard | One damaged result and its exact replacement site appear beside untouched valid neighbors; replacing everything or simply choosing a best item fails. |
| budget | One existing human and one DATA group containing the tray's results and the removed/replacement pair; the tray is not a retained DP table unless the DP owner/beacon independently fires. |
| prompt | handcrafted 1:12 miniature diorama stop-motion still, 4:3, deep focus, warm kitchen workbench, one soft light. Canonical Ness, long dark curls, black jacket, gold badge, lowers ONE fresh muffin into the only empty fitted recess of a shallow plain serving tray. Its one charred collapsed predecessor lies immediately beside that recess; three intact finished muffins remain untouched in their snug places. Her other hand stays clear of the good muffins. Ness has level brows, a small closed smile, shoulders relaxing, head and gaze lowered to the one precise replacement, weight leaning gently into that action. The blackened predecessor and fresh replacement make a comic pair. No oven glow, whole new batch, discarded good food, arrows, numbers or text. |
| question | Why are the good muffins left in place while just this one is replaced? |
| hint | Find the damaged result, its empty site, and the neighboring results that remain usable. |
| nearMiss | Rebuilding every result after any local change |
| nearMissRequires | valid neighboring results also being discarded or remade; these remain intact and untouched while only the affected site changes |

#### Dangling handle

| Field | Value |
| --- | --- |
| id | dangling-handle |
| name | Dangling handle |
| meaning | a surviving reference no longer identifies a live usable target |
| observation | H raises a detached suitcase handle whose broken mounting stubs match the torn holes in a collapsed suitcase below. His lifting hand holds only the handle while the ruined case and its contents remain on the floor. |
| inference | the handle survived the loss of its usable target; trying to use that handle cannot access the original intact object. |
| hops | 2 |
| code | After the referent's lifetime ends, do not dereference the retained handle; validate its lifetime or generation, clear it, or obtain a fresh valid reference as the reference design requires. |
| when | The reference explicitly discusses freed objects, expired resource handles or lifetime validation. Authoring limits: The detached handle and destroyed target connection must both be visible. A still-live but outdated result is stale-answer. Do not generalize manual-memory dangling pointers to strong references in garbage-collected systems, or claim every stale handle causes a crash. Broken transport alone is not an algorithm until its lifetime relation is supplied. |
| guard | The raised handle's broken attachments match the destroyed target below; a live but merely outdated result is a different relationship. |
| budget | One existing human; the detached handle, collapsed case and its contents are one relationship DATA group. No second character or replacement case. |
| prompt | handcrafted 1:12 miniature diorama stop-motion still, 4:3, deep focus, warm human-scale entry room, one soft light. Canonical H, the tallest dad in the cast, navy shirt and gold star badge on a chain, has confidently lifted only a detached suitcase handle. Its two broken mounting stubs visibly match torn openings in the collapsed unusable suitcase lying below; the case and its contents remain fully on the floor. Keep a broad air gap between the raised handle and ruined case. H's brows are raised, mouth closed and flat, head and chest turned down toward the fallen target, one hand paused high and weight shifted onto his heels. The useless handle is the whole joke. No intact second suitcase, magical floating contents, pointer arrows, labels or text. |
| question | Why does lifting this surviving handle no longer lift the intended object? |
| hint | Trace the handle's broken attachment points to the target that used to support them. |
| nearMiss | A valid reference to an intact usable object |
| nearMissRequires | a live target still connected through a valid attachment; this handle remains while that target's usable connection is gone |

#### Saturated bound

| Field | Value |
| --- | --- |
| id | saturated-bound |
| name | Saturated bound |
| meaning | a result stays at a defined bound when further input would exceed it |
| observation | Bruno pushes a flat dough press onto two solid spacer blocks. Both edges of the plate already rest on the spacers, leaving a fixed visible thickness of dough below; his extra force cannot move the plate past them. |
| inference | the physical stop has been reached; further pressure leaves the output at that limit. |
| hops | 2 |
| code | Clamp a value with result = min(upper, max(lower, value)); once value is beyond a bound, further movement in that direction leaves result at that bound. |
| when | The reference explicitly clamps, saturates, caps or floors a computed value under fixed bounds. Authoring limits: Both a reached bound and attempted further change must be visible. This is not overflow wraparound, rejection, input truncation or a proof that every repeated operation is idempotent. Unlike idempotent-press, the limit constrains a range of increasing inputs rather than matching one completed shape. No gears or numbered ruler. |
| guard | Both plate edges already touch solid stops while further force is applied; the output stays at the bound instead of wrapping around. |
| budget | One existing human; dough, press plate and its integral stop blocks form one setting mechanism plus one DATA group. Charge a new mechanism as an element if it is not existing furniture. |
| prompt | handcrafted 1:12 miniature diorama stop-motion still, 4:3, deep focus, warm baking workshop, one soft light. Canonical Bruno, bald muscular man with beard and black UNO tee, pushes both palms hard on a simple flat hand-press plate above dough. Two thick solid wooden spacer blocks flank the dough; BOTH plate edges already sit flush on those blocks, visibly fixing the remaining dough thickness. No gap exists between plate and stops and no plate part can pass them. Bruno's brows pinch, lips press closed, shoulders rise and knees bend under exaggerated useless effort, gaze fixed on the stopped plate. The solid stops stay straight and unbroken. No cracks, gears, scale markings, arrows, extra people or text beyond canonical costume text. |
| question | Why does more pressure stop making the dough any thinner? |
| hint | Follow the plate's edges to the solid surfaces that now support them. |
| nearMiss | Arithmetic wrapping around after exceeding a limit |
| nearMissRequires | a value reappearing at the other end of its range; this output remains fixed at the same reached bound |

#### Partial batch

| Field | Value |
| --- | --- |
| id | partial-batch |
| name | Partial batch |
| meaning | a nonempty remainder needs one additional capacity-limited group |
| observation | Tya packs three cupcakes into two identical boxes, each with exactly two fitted cupcake wells. One box is full with two cupcakes; the third cupcake occupies one well of the second box while its other well remains empty. |
| inference | one full box cannot hold the remaining cupcake; the partial remainder still consumes a second box. |
| hops | 2 |
| code | For n >= 0 items and integer capacity c > 0, groups = n // c + (1 if n % c != 0 else 0), equivalently ceil(n / c). Empty input needs zero groups. |
| when | The reference groups non-divisible work into pages, chunks, packages or fixed-size batches and counts the final partial group. Authoring limits: Every capacity well and all items must be countable. The unused final space proves rounding up, not wasted input or an off-by-one error. Do not use floor division for a positive remainder or add an extra group when n is exactly divisible. The boxes are data containers, never BFS baskets. |
| guard | All three items and both two-slot boxes remain countable; the last box has one occupied well and one empty well. |
| budget | One existing human; three items and the two visibly capacity-limited boxes form one DATA group on existing furniture. |
| prompt | handcrafted 1:12 miniature diorama stop-motion still, 4:3, deep focus, warm kitchen table, one soft light. Canonical Tya, high ponytail and pink hoodie over T tee, packs exactly THREE cupcakes into exactly TWO identical shallow boxes. Each box has exactly TWO large fitted circular wells. The first box is full with two cupcakes; Tya places the third cupcake into one well of the second box, whose other well is clearly empty. Keep every well visible from a three-quarter view; no lid hides capacity. Tya has lifted brows, a small closed smile, head tilted at the comically lonely last cupcake, shoulders relaxed and weight forward over the placement. No spare cupcakes, baskets, numeric labels, arrows or text beyond canonical costume text. |
| question | How many boxes are needed even though the last one is only half full? |
| hint | Count each box's capacity, then find the item left after the first full group. |
| nearMiss | Discarding the remainder and counting only full groups |
| nearMissRequires | permission to omit the leftover item; this third cupcake must be packed and therefore needs the partial second box |

#### Overlap correction

| Field | Value |
| --- | --- |
| id | overlap-correction |
| name | Overlap correction |
| meaning | subtracting the shared intersection once when combining two totals |
| observation | Leo lifts one edge of each of two translucent cloth rectangles over a plain tabletop. Their offset overlap forms a clearly doubled central patch, while each cloth has a separate single-layer end and all four outer edges remain visible. |
| inference | the shared middle belongs to both coverings and would enter both totals; remove one count of that overlap to count the union once. |
| hops | 2 |
| code | count(A union B) = count(A) + count(B) - count(A intersection B), for finite sets or a compatible additive measure. |
| when | The reference uses two-set inclusion-exclusion or removes double-counted overlap from compatible quantities. Authoring limits: The two separate extents and their shared part must be visible through real layered material, not color alone. This is not geometric area unless the reference counts area, nor the complete formula for three or more sets. Do not replace the booking-board interval beacon when that independently fires; this cue supports its arithmetic only when the actual code subtracts overlap. |
| guard | Both cloths' separate extents and crossing edges reveal a shared double-layer patch; two disjoint coverings require no correction. |
| budget | One existing human; the two overlapping cloths form one comparison DATA group on existing furniture. No separate Venn diagram, labels or counting board. |
| prompt | handcrafted 1:12 miniature diorama stop-motion still, 4:3, deep focus, warm worktable, one soft light. Canonical Leo, huge round glasses, olive jacket and oversized boots, holds up a near corner of each of TWO translucent woven cloth rectangles lying offset across one plain table. Show a broad central DOUBLE-LAYER patch with both physical fabric edges crossing it, plus a broad SINGLE-LAYER end on each side. Mesh and thickness make the overlap clear even without color; all outer boundaries stay visible. Leo bends toward the doubled patch, brows lifted, lips closed in a slight smile, shoulders forward, one cloth corner in each hand. No printed sets, diagram circles, numbers, arrows, extra cloths or people. |
| question | Which part would be counted twice if you simply added both cloth totals? |
| hint | Follow each separate cloth through the middle and compare the number of layers there. |
| nearMiss | Adding two disjoint groups without adjustment |
| nearMissRequires | no shared members or covered region; the central patch visibly belongs to both cloth extents |

#### Conserved transfer

| Field | Value |
| --- | --- |
| id | conserved-transfer |
| name | Conserved transfer |
| meaning | a transfer redistributes a quantity while preserving its total |
| observation | Tya moves one solid piece of clay from the belly of one simple clay figure into the other figure's belly. The donor's fresh cavity matches the transferred piece exactly, and every visible scrap stays on the closed work tray. |
| inference | the receiver gains the same clay the donor loses; distribution changes while the combined amount stays constant. |
| hops | 2 |
| code | Transfer delta with a' = a - delta and b' = b + delta, so a' + b' = a + b, under the reference's domain and no-loss assumptions. |
| when | The reference relies on a conserved sum, balanced exchange or redistribution within a closed modeled system. Authoring limits: Show equal loss and gain as the same transferred material, without hidden sources or discarded scraps. Do not infer that each individual value stays constant, or that floating-point arithmetic, real-world transfers and external fees conserve exactly without assumptions. These plain clay figurines are objects, never extra cast humans or minions. |
| guard | The donor's missing cavity exactly matches the single piece entering the receiver; no extra material or discarded scraps appear. |
| budget | One existing human; the two clay figures, matching cavity and transferred piece form one DATA group. A shallow work tray contains the transfer but is not an accumulation vessel. |
| prompt | handcrafted 1:12 miniature diorama stop-motion still, 4:3, deep focus, warm clay workshop, one soft light. Canonical Tya, high ponytail and pink hoodie over T tee, moves ONE chunky clay piece from the belly of one simple featureless clay figurine into the belly of another. The donor has a large fresh scalloped cavity that EXACTLY matches the piece still visible between Tya's hands and the receiver's new belly. Both figurines stand on the same shallow plain work tray; no scraps or outside clay exist. Tya's brows lift, eyes follow the transferred lump, lips form a small closed smile, shoulders turn with her hands and weight shifts toward the receiver. The paired hollow and bulge carry the joke. No scales, measuring marks, extra people, arrows or text beyond canonical costume text. |
| question | What stays unchanged while one belly shrinks and the other grows? |
| hint | Match the missing material to the very same piece entering the other figure. |
| nearMiss | Increasing the total amount by creating new material |
| nearMissRequires | a new external source or material appearing without a matching loss; this receiver gains the same piece missing from the donor |

#### All-results join

| Field | Value |
| --- | --- |
| id | all-results-join |
| name | All-results join |
| meaning | waiting for every required distinct task before consuming their combined results |
| observation | Ness steadies a serving tray with three distinctly shaped recesses: a bread plate and a fruit bowl fill two, while the third soup-bowl recess is empty. The matching soup bowl is visibly only half filled under a still-pouring pot beside the tray; the completed two dishes remain held back with the tray. |
| inference | the combined meal requires three different results; the two completed dishes must wait for the remaining soup task. |
| hops | 2 |
| code | Start the required distinct jobs, await all required completions, then build or consume their combined result. Failure and cancellation follow the reference API's explicit policy. |
| when | The reference uses a join, barrier or aggregate await across distinct required tasks whose results are needed together. Authoring limits: Show distinct outputs, the complete required set and one visibly unfinished member. shared-result has matching requests for one job; this has different jobs for one combined use. Do not infer atomic side effects, simultaneous start, all-or-nothing transactions, or that every await-all API waits after a failure. No second serving trip begins early. |
| guard | Two distinct finished dishes wait beside the missing third place and its still-unfinished dish; matching callers sharing one job is different. |
| budget | One existing human; the three result sites and outputs form one DATA group, with the unfinished vessel belonging to existing kitchen/workshop furniture or charged as one additional element. |
| prompt | handcrafted 1:12 miniature diorama stop-motion still, 4:3, deep focus, warm kitchen workbench, one soft light. Canonical Ness, dark curls, black jacket, gold badge, holds a serving tray with THREE distinct fitted recesses. A finished bread plate fills one and a fruit bowl fills another; the clearly bowl-shaped third recess is empty. Directly beside it, the matching soup bowl is only HALF filled under a tilted pot whose thick stream is still pouring; the pot rests on a simple fixed cradle, no unseen hand. Ness waits with the whole tray, brows gently pinched, closed mouth, shoulders braced and gaze on the unfinished bowl. Keep bread, fruit and missing soup visibly different. No extra diners, duplicated dishes, moving finished food, gears, arrows or text. |
| question | Why is the ready bread and fruit still waiting on the tray? |
| hint | Compare the tray's complete set of places with the one distinct dish still being finished. |
| nearMiss | Matching callers sharing one unfinished computation |
| nearMissRequires | identical requests converging on the same output; this tray requires three different results and is missing one of them |

#### Exclusive access

| Field | Value |
| --- | --- |
| id | exclusive-access |
| name | Exclusive access |
| meaning | only one participant may use a protected shared resource at a time |
| observation | Ness operates the only work surface inside a small open-front workshop booth whose side entrance is latched from inside. Bruno waits outside with an unfinished piece that needs that same surface, while Ness remains free to finish her work and release the latch. |
| inference | the shared workspace is already in use by one holder; another participant must wait until that holder releases access. |
| hops | 2 |
| code | Acquire the mutex before the critical section and release it in guaranteed cleanup; only its holder may access the protected operation while it is locked. |
| when | The reference explicitly protects shared state with mutual exclusion or grants one exclusive resource lease at a time. Authoring limits: Show one actual holder working, the same needed resource and another blocked entrant. circular-wait additionally requires a closed resource dependency cycle, absent here. No fairness, FIFO admission, deadlock freedom, reentrancy or cross-process guarantee follows from a lone lock. The latch is not a striped pruning barrier, trap door or map key. |
| guard | One holder freely works inside the latched shared workspace while another waits outside; the holder needs no resource from that waiter. |
| budget | Two existing humans plus their work as one DATA group; the booth must be the room's existing structure furniture or cost one element. Its small latch is integral, not a second signature prop. |
| prompt | handcrafted 1:12 miniature diorama stop-motion still, 4:3, deep focus, warm human-scale workshop, one soft light. A small open-front wooden workshop booth clearly reveals its ONE work surface. Canonical Ness, dark curls, black jacket and gold badge, is inside actively shaping one clay piece; the booth's side entrance is latched from inside by a plain short bolt. Canonical Bruno, bald bearded muscular man in black UNO tee, stands outside that side entrance holding an unfinished clay piece that needs the occupied surface. Ness has level brows, closed lips and shoulders forward over her free-moving hands; Bruno's lips are flat, brows lifted, shoulders lowered and gaze on the working holder. She needs no object from him to finish. No padlock keys, chains, boards, striped bars, second workstation or text beyond canonical costume text. |
| question | What must the waiting worker obtain before using this same workspace? |
| hint | Identify the current holder, the occupied resource, and who can release its entrance. |
| nearMiss | Deadlock between workers holding each other's needed resources |
| nearMissRequires | the current holder also waiting for a resource held by the outside worker; she can finish and release access without him |

#### Order matters

| Field | Value |
| --- | --- |
| id | order-matters |
| name | Order matters |
| meaning | exchanging the order of two operations can change the result |
| observation | Tya compares two matching cupcakes with matching candles. On one, icing has flowed around and over the already-inserted candle; on the other, a clean candle passes through a fresh puncture in an already-set smooth icing cap. |
| inference | icing after inserting the candle coats it, while inserting after icing leaves it clean; the reversed operation order gives different outcomes. |
| hops | 2 |
| code | For the pictured input, f(g(x)) != g(f(x)); preserve the reference's required operation order instead of assuming the operations commute. |
| when | The reference depends on sequencing two transformations, validates before mutating, or demonstrates noncommuting operations with an actual counterexample. Authoring limits: Both operation orders must leave visible physical evidence on otherwise matching inputs. Mere different outputs do not prove the order changed; input differences, tools and materials must be controlled. Do not infer which order is correct without the stated task. No left-to-right arrows: the evidence must survive mirroring. Candles remain unlit. |
| guard | Otherwise identical inputs show icing over one candle and a clean candle puncturing set icing; the physical traces must establish reversed order. |
| budget | One existing human; the two controlled outcomes form one comparison DATA group on existing furniture. No duplicated person, comic panels or temporal arrows. |
| prompt | handcrafted 1:12 miniature diorama stop-motion still, 4:3, deep focus, warm baking table, one soft light. Canonical Tya, high ponytail and pink hoodie over T tee, compares TWO otherwise identical cupcakes with identical UNLIT plain candles. On one cupcake, a thick poured icing layer visibly continues UP and OVER its already-inserted candle, coating the candle's sides. On the other, a clean candle has just been pushed through a crisp puncture in an already-set smooth icing cap; lifted crumbs of icing ring its clean shaft. Show both causal textures large. Tya's hands hover separately over the two results, brows raised, closed smile, head tilted between them and shoulders open. No flames, unequal ingredients, third cupcake, arrows, sequence numbers or text beyond canonical costume text. |
| question | Why did the same two ingredients produce different candle surfaces? |
| hint | Decide which operation must have happened last from the icing's physical edges. |
| nearMiss | Two operations whose order never changes the result |
| nearMissRequires | equal results for both orders on the same input; these controlled examples leave different final surfaces |

#### Fallback tool

| Field | Value |
| --- | --- |
| id | fallback-tool |
| name | Fallback tool |
| meaning | switching to an available alternative when the preferred operation fails |
| observation | Leo finishes mixing batter with a fork while a visibly broken whisk lies beside the same bowl. The whisk's detached wires cannot stir, while the fork is immersed in the batter and leaves the active mixing furrow. |
| inference | the preferred tool cannot complete the job; the working alternative continues the same required task. |
| hops | 2 |
| code | Attempt the primary operation; on the documented recoverable failure, run the compatible fallback. Propagate failures outside that fallback contract. |
| when | The reference explicitly provides an alternate implementation, resource or recovery path that still satisfies the task after a defined primary failure. Authoring limits: Show a failed primary and a functioning substitute on the same job. A retry uses the original operation; an unrelated second task is not fallback. No promise of equal speed, quality or side-effect safety follows unless the reference provides it; account for partial primary effects before retrying or switching. |
| guard | A visibly broken primary tool lies unused while a different working tool continues the same task; another attempt with the broken tool fails. |
| budget | One existing human; failed and active tools plus the bowl are one relationship DATA group on existing furniture. No extra helper human. |
| prompt | handcrafted 1:12 miniature diorama stop-motion still, 4:3, deep focus, warm kitchen workshop, one soft light. Canonical Leo, eight-year-old with huge round glasses, olive jacket and oversized boots, uses an ordinary fork to stir thick batter in one bowl. A broken whisk lies immediately beside the SAME bowl: its detached bent wire head sits visibly separate from its useless handle. The working fork is immersed, pulling one clear mixing furrow through the batter. Leo has level brows, relaxed lids, a small closed smile, head lowered to the useful fork, shoulders unbunched and weight leaning steadily into the substitute tool. The tiny successful fork beside the grand failed whisk makes the joke. No second bowl, working replacement whisk, arrows, labels or extra people. |
| question | How can the job continue after the whisk breaks? |
| hint | Find the failed preferred tool and the different tool now doing its actual work. |
| nearMiss | Retrying the same failed primary operation unchanged |
| nearMissRequires | another attempt with the original tool; the broken whisk remains unused while a different functioning tool takes over |

#### Deadline stop

| Field | Value |
| --- | --- |
| id | deadline-stop |
| name | Deadline stop |
| meaning | unfinished work stops when its allotted deadline is reached |
| observation | Beside Bruno's unfinished clay press, a fixed hourglass-shaped sand reservoir has emptied into a separate lower receiving cup. That cup visibly weighs down a broad lever whose opposite end has stopped the press handle; a half-shaped piece remains under the arrested plate. |
| inference | the available interval has expired and triggers the physical stop; the remaining work is cancelled before completion. |
| hops | 2 |
| code | Set a deadline, detect its expiry, and have cooperative work or a cancellation-aware operation stop when that deadline is reached. Merely timing out the caller does not prove the underlying work stopped. |
| when | The reference both observes a timeout or deadline and actually cancels or halts the unfinished operation; a caller giving up alone is insufficient. Authoring limits: Show elapsed timer, causal stop and unfinished work together. aged-wait proves elapsed delay without cancellation; normal completion leaves no unfinished task. This cue does not imply instant interruption, rollback, reclaimed side effects or cancellation of every child task. The timer has no recursion gears or numeric duration. Its upper reservoir is fixed and its lower receiving cup moves independently: a sealed hourglass has constant total weight and cannot trigger this lever merely by redistributing its sand. |
| guard | An emptied fixed reservoir fills an independent cup that trips a visible stop against unfinished work; elapsed time without stopping is insufficient. |
| budget | One existing human and unfinished DATA group; the sand timer with independently supported receiving cup and directly linked stop costs one mechanism element unless already part of the setting. It never substitutes for environmental Big-O danger. |
| prompt | handcrafted 1:12 miniature diorama stop-motion still, 4:3, deep focus, warm clay workshop, one soft light. Canonical Bruno, bald bearded muscular man in black UNO tee, holds a plain lever press arrested above a visibly HALF-shaped clay star. Beside the handle, an hourglass-shaped timer has a fixed EMPTY upper sand reservoir with an open narrow neck, clearly separated from an independent lower receiving cup now FULL of sand. The cup sits on one end of a broad pivoted wooden lever; its gained sand weight lowers that end and raises the opposite stop into solid contact with the press handle. Show the fixed reservoir, air gap, independent cup and short linkage clearly, no hidden gearwork. Bruno has raised brows, closed flat mouth, shoulders pulled back, feet braced and eyes on the blocked handle while unfinished clay stays untouched. No clock numerals, fire, arrows, extra people or text beyond canonical costume text. |
| question | Why has the press stopped while the clay piece is still unfinished? |
| hint | Trace the emptied fixed reservoir, separate filled cup, and lever touching the stopped handle. |
| nearMiss | A long wait during which the task remains able to continue |
| nearMissRequires | ongoing work without a deadline-triggered stop; here the elapsed timer has physically arrested the unfinished operation |

#### Propagation lag

| Field | Value |
| --- | --- |
| id | propagation-lag |
| name | Propagation lag |
| meaning | asynchronous update delivery temporarily leaves another replica on an older state |
| observation | Ness's nearer workstation has a newly fitted star-shaped insert, while Tya's farther matching workstation still uses an old round insert. A second matching star insert travels between them on one plain transport tray, with the old removed round insert beside Ness's updated station. |
| inference | the new state has reached one station but its update is still in transit to the other; the other station temporarily exposes the old state. |
| hops | 2 |
| code | After one replica accepts revision r+1, another may still serve revision r until that update is delivered and applied; eventual convergence requires the reference's delivery and conflict-resolution assumptions. |
| when | The reference permits asynchronous replication, delayed synchronization or temporarily stale reads while an update propagates. Authoring limits: Show matched stations, the former state, one applied change and the same change in transit. Different unrelated tasks prove no lag. lazy-switch stores a deliberate deferred tree update, whereas this is delivery delay between replicas. Do not promise a time bound, read-your-writes, automatic conflict resolution or guaranteed convergence without its assumptions. No phantom message labels or invisible network links. |
| guard | Matched stations show one applied star update, one older round state and the same star update still in transit; unrelated jobs are insufficient. |
| budget | Two existing humans and one comparative DATA group; the two matched workstations must reuse the room's structure furniture. If their connection and update cannot remain legible within seven elements, keep this as a standalone study card. |
| prompt | handcrafted 1:12 miniature diorama stop-motion still, 4:3, deep focus, warm human-scale workshop with two matching workstations in near-to-far depth, one soft light. Canonical Ness, dark curls, black jacket and gold badge, works at the nearer station with its newly installed STAR-shaped insert; the removed old ROUND insert lies right beside it. Canonical Tya, high ponytail and pink hoodie over T tee, still uses the identical ROUND insert at the farther matching station. A second STAR insert, exactly matching Ness's installed one, sits visibly midway between them on a single plain delivery tray sliding along their connecting bench. Ness keeps level brows, closed smile and hands at her updated station; Tya keeps level brows, closed lips and hands at the old station, gaze on her current work. No messenger, arrows, letters, clocks, third station or text beyond canonical costume text. |
| question | Why does the farther station still expose the old shape? |
| hint | Compare both current inserts, then find where the matching update has reached. |
| nearMiss | An update already applied everywhere at once |
| nearMissRequires | every replica displaying the new state; one station still uses the old round insert while its new star insert remains in transit |

---

## 3a. The Gear Law — how the gearworks read

**Recursion is never one gear:** it is a cog turning a smaller cog turning a smaller cog,
so the gearworks are only ever drawn with **more than one cog visible** — inside a real
functioning clock, lift, press, or machine (the `gear-nest` beacon, §3.2).

Wherever recursion appears, these hold:

1. **Gears are exposed, never housed.** The machine is real and working — a clock tower, a
   lift's winding drum, a printing press — but its panel is off: teeth are visible and
   **meshed**, and you can see which wheel drives which. A gear that touches nothing is a
   decoration and fails the room.
2. **Nesting is the picture.** Same shape, half the size, three levels deep is the readable
   maximum (a fourth reads as texture). Each level must be recognizably _the same job_, not
   a different mechanism. **A wheel drives one or two smaller wheels — the count is the
   number of recursive calls per frame:** one smaller wheel per level is linear recursion
   (`f(n-1)`); a wheel meshing two visibly smaller identical wheels at once, each of those
   two smaller again, is tree recursion (`f(n-1) + f(n-2)`, `dfs(left); dfs(right)`). A
   forking nest stays ≤3 levels (≤7 wheels), all meshed, one turn direction, every smallest
   wheel solid and stamped `1`.
3. **The base case is stamped `1`.** The smallest gear is solid, toothless, and turns
   nothing further — the one place the nest stops. It is the only numeral the gearworks may
   carry (§1.3).
4. **Turn direction carries call vs return.** Driving inward (outer wheel turning the
   smaller one) is the call; the little gear finishing and turning its parent back out is
   the return. Freeze on one of the two — a room that shows both directions at once shows
   neither (§9 freeze rule).
5. **The gearworks work unmanned.** The nest is furniture first, so recursion renders
   with no character at all: an open clock doing the nesting by itself. **A human at the
   works is a watcher, never the drive** — they wear the `gear-nest` hushed-wonder recipe
   (§3.2), hands still, and the gears carry the meaning, not the hand.
6. **The machine must be real.** The host — clock, lift, press, mill, music box — is a
   believable object with a believable purpose in the room (§1.1, §1.4); gears floating on
   a wall are a diagram and fail. Drive weights hang on **plain machine cable, never rope or chain** —
   chains are the linked-list room's (§5).
7. **Never the design machine.** The gearworks are never on a bench, never touched, and
   host no other furniture inside (top-down memo jars stand on the housing ledge _outside_
   the works, §6); the open-panel machine of the design course
   (`open-machine`, §3.2) shows structure furniture and never a gear.

## 3b. The Light Law — how the key light reads

Every room owes the grammar **exactly one primary light source** (§1.1, §9), and tone
rides on its temperature (§8a). This law fixes where that source sits and what it may mean.
No character owns light; any human may carry a lamp, and the lamp is a prop.

1. **Off-frame by default.** The source stands outside the doorway and only its light
   enters. It costs **zero** salient elements (§1.6) and is never drawn — which is also why
   the key light comes from the **door side** and leads the eye door → anchor. Door-side
   means **from beside and above the doorway, raking across the room at roughly 45° to the
   camera axis — never from directly behind the camera** — so relief (ripple rings,
   footprints, trench, rug stripes, the step-aside shadows) casts short readable shadows.
2. **Precedence.** Tone owns the light's **temperature and shape**; this law owns its
   **origin**.
3. **The deep-source exception.** Two registers move the single source off the door side by
   design: **quiet suspense** (the one pool of lamplight) and **hushed wonder** (the glowing
   focus as the room's only source). In those rooms the deep source is legal — and the spec
   notes must name the exception. Every other register keeps the door-side wash; there is
   never a second source either way.
4. **Light is never a technique's encoding — with narrow carve-outs.** No _technique_ may
   use glow, beams, or shadow as its encoding; Badger's headlamp, a carried lamp, and
   screen glows are props that may light their own work but never carry the room's
   meaning. The carve-outs: **state markers** — small self-glows that mark data state
   (lit/flipped tiles, twin glowing duplicates) are staging (§6), not light sources, and
   may never cast light into the room; **the oddity** — impossibility is its job, so it
   may bend, aim, or defy any light (a beam turning a corner), though a technique still may
   not hide its encoding inside that impossibility; and **the lantern corridor junction**
   (§5) — the one setting whose own furniture lamps carry meaning by the bindings below;
   they are fixtures of the setting, never the key light.

**Shortest-path bindings** (the lantern corridor junction, §5 — owner-free; any human may
carry the lamp as the `lamp-carrier` beacon; use these exact mappings):

| Algorithm            | Light                                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------------------------ |
| Edge weight / cost   | Corridor **length** — the farther the room, the dimmer it arrives                                      |
| Greedy frontier      | The next-brightest doorway not yet stepped through                                                     |
| Settled set          | Corridors already lit and left behind                                                                  |
| Relaxation           | A shorter corridor found late — the room ahead **brightening a second time**                           |
| Unreachable node     | A corridor of black glass the light will not enter                                                     |
| Negative edge        | A corridor that **drinks** light and leaves the junction dimmer than before — why Dijkstra breaks here |
| Bellman-Ford re-walk | The same corridors walked again after the drinking one, re-lighting what it dimmed                     |
| A\* heuristic        | A warm draft from the goal that tilts the light toward one corridor before it has been walked          |

---

## 4. Choosing the Anchor

Resolution is mechanical. Rules fire for **owners and beacons** (§3.1–3.2) — never for
humans, who fire nothing and certify nothing.

1. **Exactly one anchor-grade rule fires** (one owner's technique, or one technique
   beacon) → that owner or beacon anchors. Done. A performed beacon is then cast (§3.4).
2. **Several fire** → the **Big Idea test**: _"What one sentence would you whisper to a
   friend so they could solve it?"_ The technique in that sentence anchors. If still
   ambiguous, three tiebreaks in order:
   - **The loop beats the prep:** the technique driving the enumeration / decision loop
     outranks one used as precompute, pruning, or acceleration. (Palindrome Partitioning:
     over a choice space the backtracking-family beacon anchors — `sad-return` walking
     back from a cut that failed — and the palindrome table is a `big-head` support.)
   - **The walk beats the choice; the action beats the moment** — this is the one place
     state-beacon precedence is stated: on a grid, graph, or tree that is _walked_
     (adjacent cells, edges, children), **Badger** or **Gigabyte** anchors and the
     backtracking-family beacons are support; over a _choice space_ (placements, cuts,
     sums that can fail) the backtracking beacons anchor. **Enumeration over a choice
     space with no failing branch** (subsets, permutations, combinations) is a DFS over
     the decision tree: **Badger anchors in a branching tunnel (not a maze)**, a basket of
     the gathered items sitting unheld on the floor at each finished tunnel end (a
     collected result — `minion-basket` props are not used), the tunnel he is in still open
     ahead; the sad return appears only when a branch actually fails (a sum overshoot, an
     invalid placement). The **state beacons** (`sad-return`, `minion-basket`) are moments:
     they anchor only when no owner or action beacon drives the loop — whatever carries
     the verb anchors, and the moment is its support (the sad return anchors N-Queens
     because nothing else walks; Badger anchors Word Search and the sad return follows
     him). Mr. Null's doorway is a marker, never a candidate (§3.1, §3.5).
   - **The ladder**, by technique family, listing owners and beacons (never humans). The
     ladder ranks _families_; it does not override the tiebreak above — a state beacon
     listed on the paradigm rung still anchors only when nothing drives the loop:
     paradigm (`big-head`, `rolled-sheet`, `greedy-grab`, `minions` / `minion-basket`,
     `sad-return`, `barrier`, `gear-nest`) >
     structure-transform (`family-table`, `shortest-rope`, `re-link`, `booking-board`) >
     traversal (**Gigabyte**, **Badger**, `tile-march`, `looping-footprints`,
     `two-walkers`, `lamp-carrier`) >
     search & order (`sliding-window`, `two-windows`, `long-arms` (not on strings — see
     §3.5 two Buffers), `too-hot-too-cold`, `split-staircase`, `taller-arrival`,
     `shelf-rank`, `shuffled-deck`, **Buffer's pattern rail**) >
     substrate (**Buffer's tiles**, `chalk-pair`, `byte-switches`).
     Every displaced MUST owner or beacon stays in the scene as support — **a fired rule
     is never dropped**. If fired rules exceed the 3-character cap, the cap yields, not the
     cast: the room may hold 4, with substrate-rung figures small at the edge doing their
     verb. (`magnifying-glass` and `open-machine` are fallbacks, rules 3–4, not rungs;
     `height-lineup` is data; Mr. Null is a marker.)
3. **Zero technique rules fire** (pure data-structure problems — hash map, a plain stack or
   queue, a heap merely _held_): **the structure furniture is the star**, investigated by
   the **magnifying-glass beacon** — any human, Prof. Quest the natural default by
   personality, never by ownership — one investigative verb, glass on the furniture's
   telling detail: **the detail under the lens is always the structure's operation
   frozen** — a tag hanging on the one hook that matches it, the top plate alone lifted, the
   front of the rope-line being served — never an idle piece of furniture. Owners never
   appear off-technique; their presence is a certificate (Gigabyte ⇒ BFS must stay true).
   Note the boundary: a heap driven by a **push/pop loop** fires the `shelf-rank` beacon —
   that is a technique, not furniture, and it anchors. Tree and trie rooms are rarely zero-rule: a BST lookup fires
   `split-staircase`, a walk fires Badger or Gigabyte, a string trie fires Buffer; when one
   truly is (a structure built and merely held), the magnifying glass investigates the
   stairwell or drawer wall and the depth-scale human (§5) stands in frame — they may be
   the same person.
4. **Design-course problems** (the whole design course — LRU cache, rate limiter, the
   rest): **the workshop bench and the `open-machine` beacon anchor** — any human, hands
   inside the open-panel machine (§5), Prof. Quest the default casting (his backpack's
   compartments emptied out as its parts only when he is the one cast). The machine's
   internals still encode the real structures as furniture, and any owner or beacon whose
   rule fires appears as support. This overrides rule 3 for the design course.

**Mr. Null never anchors** (§3.1): he marks the invalid choice while an owner or beacon
carries the verb.

**Co-anchors** are allowed only when two owners/beacons perform **one shared action** as a
single visual unit (two Buffers comparing the end tiles of one rail). They count as 2 of
the 3-character budget, leaving at most 1 support. Never two separate focal actions — an
owner tunneling while a human walks back from a dead branch is anchor plus support, not a
pair. The spec records a pair as `anchor: { pair: [...], action, faces }` (§10).

**Humans never fire.** If the encoder finds itself writing "H's rule" or "Leo's rule", the
spec is wrong: only the owner and beacon rows in §3.1–§3.2 fire, and the humans are cast
afterwards (§10 step 4).

---

## 5. Settings Lexicon — structure → room

The SETTING encodes the **invariant-carrying structure** — the one the solution maintains
or queries. Input-delivery structures (the stream slot, the scanned array) nest as
furniture inside it; a beacon's prop kit may satisfy that nesting. No setting binds a
human.

| Structure                      | Room & built-in furniture                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Array / list                   | **Pantry / locker wall / shoe-cubby wall**: one long run of identical bins. Bins are unnumbered — position IS the index; paint index numerals only when index arithmetic is itself the idea. When the _values_ are what the solution compares, a **height lineup of canonical people-as-data** (§6) may stand in for the bins. Bins may carry hinged lids (the visited staging, §3.3): open behind the performer = done, lidded ahead = not yet — the early-return and `continue` stagings ride on it; an empty bin with its lid open and nothing taken is None (§6 emptiness law); a sliding peg on the wall post (best-so-far), a run used as buckets, a turntable of bins, a shelf of one jar per bin — implementation props below                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| String                         | **Compositor's bench**: a long tile rail holding single-letter tiles in one row (Buffer's home turf — he owns strings, §3.1); word ends are blank, slightly lower spacer tiles he steps over; a character-indexed count is a flat wooden type case of fixed compartments lying on the bench (§3.3 frequency); output is a flat tray of set tiles — any shorter second rail is Buffer's pattern rail, never output                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Hash map / set                 | **Entry-hall key cabinet**: a **free-standing pegboard grid of many identical hooks hung with numbered tags**, no board behind it, no bars — each key has exactly one hook, found instantly; a free-standing pegboard always means the key cabinet, and it never appears in an intervals room (the booking board's keys hang from its own row ends, §3.2). Setting only; a zero-rule room here anchors on the magnifying glass (§4.3). **Set vs map vs counter** (one per room, stated in the spec): a SET hangs the numbered tag alone; a MAP hangs a small pouch or fob beneath the tag on a short cord (knots or pebbles ≤4 = the value — never a brass key, the booking board's); a COUNTER stacks identical tags on one hook (the pile is the count). A bare hook among hung ones is a miss — `if k not in d` (§6 emptiness law)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Stack                          | **A plain tower of stacked plates or trays**: only the top one is liftable — the pile teeters, the top plate sits proud and ready, lifted a hand's width by nothing (no ordering among plates, no bin, no output row). An empty stack is the bare trivet or table-top the tower stood on (§6 emptiness law); matched pairs are lids that seat only on the top plate (`plate-and-lid`, below). **The lift belongs to the stack-as-setting alone:** a plate tower nested as furniture in another room (Badger's explicit stack, the two-tower queue) keeps its top plate seated — one impossibility per room (§8). Zero-rule: the magnifying glass on the top plate (§4.3); **no human lifts plates** — a human's hand re-ranking a shelf is the heap's `shelf-rank` (§3.2). A **monotonic stack is NOT the tower**: it is the height lineup of canonical people-as-data with `taller-arrival` for a less-than pop or `shorter-arrival` for a greater-than pop (§3.2); the corresponding shorter or taller lineup members step aside                                                                                                                                                                                                                                                                                                                                                                         |
| Queue                          | **Ticket hallway**: rope-line from door to counter, first in line served first; 2–3 distinct canonical people-as-data in line wear the waiting posture (§8a), retaining exact face, hair, costume and palette. A **deque** is the same rope-line with a serving counter at BOTH ends and the rope open at both ends, canonical lineup members facing whichever counter serves — only when the deque itself is the held structure (`queue-two-counters-deque`); a sliding-window maximum stays the height lineup (Stack row)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Linked list                    | **Chain workshop**: chains across the ceiling, each link clipped to the _next_ only — **both ways only when the spec declares a doubly linked list** (two clips per link, one up and one down: `node.prev` exists, O(1) unlink from the middle; full-size workshop chains only); the `re-link` beacon (any human) welds or reverses; list reversal may also use the reversal modifier (§3.3). Link SIZE is the value (a sorted list is a chain graded down its length; merge = two heads held side by side, the smaller clipped on); the null end is the last clip hanging open (§6 emptiness law); ordinary chains hang straight from plain ceiling hooks — a **dummy head** is a blank oversized starter ring of a different dull metal between the hook and the first real link, carrying nothing (`dummy-ring`); a snap-hook on a wrist cord clipped to the link ahead of the live link is the saved `next` (`carabiner-saved-next`). Chains hang here and nowhere else — never across a branch mouth, never in a hand outside this room; the one carve-out is the **miniature chain inside the design machine** (Design row), never full-size, never in a hand                                                                                                                                                                                                                                                    |
| Tree                           | **Stairwell landing**: a **split staircase** that divides in two at every landing, at most three landings visible. BST lookup is the `split-staircase` beacon (a comparison rejects one flight, continues down the other). **Depth-scale staging rule:** every tree room stages one human body as the unit of measure — **standing full-height on a landing, boot on the first step of one flight, palm on that landing's rail, facing up the well; at least one full flight rises above his head and one descends below his feet**, so depth reads as a count of him. Any adult-frame human (H, Bruno, Quest, Ness); H is the fastest read, and the default only where no neighbor stars him (§3.4); the body counts as starring (§5b). In a `split-staircase` room the performer at full height on the landing _is_ the depth-scale body (facing down, §3.2) — the upward-gaze pose is for non-BST tree rooms. A **null child** is the handrail ending in a rounded cap on a short newel post with plain floor beyond — same wood, same light, no flight (a leaf is capped on both sides); never dark, roped or folded (that is the discarded flight), never boarded (trap door), never striped (barrier) — `if not node: return` (`rail-end-cap`, §6 emptiness law). `node.val` sits in a chest-height wall niche on the landing — ≤4 pebbles, or one numeral tile when values must be read (`landing-niche-value`) |
| Graph                          | **Detective case room**: corkboard of photos joined by taut string; direction shown by small paper arrowheads threaded onto the string (arrowheads live on strings only — never on a tile, the floor or a lintel). Visited = photos turned face-to-the-board on their pins, backs out, strings attached (`corkboard-photo-flip`); components = two or three separate clusters with bare cork between (`graph-clusters-components`); the edge list = a loose stack of clipped photo pairs on the desk below, some already pinned up, no hand on them (`edge-list-on-the-desk`). When an owner _walks_ it, the graph may render as the partition maze (next row)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Maze                           | **Partition maze**: waist-high hedges or panels laid over a grid or graph plan, low enough that the doorway camera reads the whole plan, dead ends visible, one entrance. **Badger + maze = DFS with recursive backtracking** — Badger digs a hand-deep trench along the tiles he has walked, pickaxe mid-swing into the floor of the next open cell, dead-end trenches ending at a chalk X on the panel (§3.1); **Gigabyte + maze = BFS** (§3.5). Never a maze without an owner in it. Badger's _decision tree_ (enumeration with no failing branch, §4.2) is a branching tunnel, not this maze                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Grid / matrix                  | **Tiled floor room**: bold checkerboard floor — the floor _is_ the input. Simulation = the `tile-march` beacon (tiles behind the walker flipped to the opposite checker shade, a crisp boundary at the trailing heel); traversal = partitions rising from the tiles into the maze above; placements = the tiles, with Mr. Null's doorway on the attack line. The checkerboard stops a hand's width short of every wall behind a plain wooden skirting strip — the bounds check (`skirting-bounds`); blocked cells are the maze's own panels or hedges rising from those tiles — never a missing or drained tile (Mr. Null's sightline), never a crate; copy-based simulation lays a fresh tile OVER each processed tile instead of flipping it (`laid-over-tiles`); a stored cell is a palm-sized chip in the floor's own checker pattern (`checker-chip-state`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Heap                           | **Trophy shelf**: slots in a visible size order, the _watched_ item in the top slot — best OR worst, whichever the solution tracks; a size-bounded heap is a shelf with exactly k slots, overflow ejected into a bin below; an unbounded one has an output row beside it. No owner; a push/pop loop over it is the `shelf-rank` re-ranking beacon, any human. Two balanced heaps (a running median) = two shelves back to back, top slots side by side at the centre (`two-mirrored-shelves-median`); a tuple entry = two unlike objects lashed with one short slack cord (`lashed-pair`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Trie                           | **Wall of tiny nesting drawers**, floor to ceiling: opening a drawer reveals smaller drawers inside, branching; shared prefixes are shared outer drawers — the nesting, not the labels, carries the idea. Buffer's tiles go into the drawers when words are the data; the depth-scale human (Tree row) stands at it, one hand on a drawer, **the wall rising at least one body-height above his raised hand**. **End of word** = one small plain closed box on the open drawer's floor beside its inner drawers; a drawer with inner drawers and no box is a prefix only; a drawer opening onto bare wood is the branch's end (`trie-closed-box-end-of-word`, §6 emptiness law)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Intervals / ranges             | **Hotel booking board** (the `booking-board` beacon, §3.2 — it replaces the calendar wall): a plain wooden board of ledges (rooms or resources) and shallow vertical grooves (days); bookings are smooth coloured slats lying along a ledge, overlapping in a row's timeline; cast portraits ride the slats as small pinned cards; each row ends in its own key hook at the board's edge (never a pegboard); a vertical brass rod — the current-day divider — slides in the grooves; no writing anywhere. Merging = two overlapping slats fused into one longer slat. The unsorted input = a shallow tray of jumbled slats at the door-side depth station, no hand on it, the board beyond already holding its slats in order — `sort` first (`board-loose-slat-tray`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Stream                         | **Conveyor — the parcel slot**: parcels arriving endlessly through a wall slot (usually nested — the kept structure is the setting). Say _parcel slot_ in copy, never _window_ — that word is the `sliding-window` frame's. A fixed window of k over the stream = a flat troughed belt section with exactly k depressions, the newest parcel just dropped in, the oldest tipping off down a floor chute, no upright frame (`stream-k-trough`); `peek` = the slot's flap propped by the anchor's fingertips, the next parcel visible but still beyond the threshold (`peek-flap`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Recursion / call stack         | **Gears inside a real functioning machine** — a clock tower's works, a lift's winding drum, a press: exposed meshing cogs, each wheel driving one or two visibly smaller ones (the count is the number of recursive calls, §3a), the innermost solid and stamped `1`; never on a bench, never touched. Use as the room only when the recursion _is_ the structure (pure recursive problems, the call stack itself); otherwise it nests as gear furniture inside the data structure's room, unmanned. Top-down memoization sets the memo jars on the machine's housing ledge, one per gear level, the big head's finger on the full jar of the level being asked (`memo-jars-on-the-works`, §6)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Weighted graph / shortest path | **Lantern corridor junction**: a landing where several corridors of visibly different **lengths** open off one hub, each with its own lamp, brightness falling with distance so the nearest room is the brightest. Light bindings in §3b; owner-free — any human may carry the lamp (`lamp-carrier`). An unweighted graph stays the detective case room or the maze. One-way corridors are not drawn at the junction — light alone speaks here (§3b), no arrowheads; direction rides in the spec notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Range query / segment tree     | **Breaker panel**: a hinged metal panel of tiered switches in three sizes, each upper switch visibly governing the whole span of switches beneath it, one flip changing a range at once; mounted with its top above head height — **never a single flat row of eight** (that is `byte-switches`, §3.2). Open slot (§14): structure-star under the magnifying glass, with the depth-scale human in frame because it is a tree. Lazy propagation = one large upper switch thrown while the smaller switches beneath it still hold their old positions, the lens or hand on a lower switch elsewhere, never on the thrown one (`lazy-switch`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Design / system                | **Workshop bench**: the machine being designed sits on the bench, panel open, **a human's hands inside it** (`open-machine`, any human, Quest the default) — its internals are miniature data-structure furniture (hooks, a plate tower, a rope-line, bins — and, for a cache's list, a **miniature chain**: each hook's tag tied by a short cord to one link, the near-end link being re-clipped at the far end, the far link hanging over a small bin; the one chain outside the workshop, never full-size, never in a hand), **never gears**; the machine's front carries one control per public method — a feed slot, one lever or crank, a delivery lip — at most three of unlike shape, with a visibly fixed hook or slot count when the design has a capacity (`bench-slot-lever-lip`); a queue from two stacks = two plate towers side by side inside the panel (`two-plate-towers-queue`). It anchors every design-course problem (§4.4). Reserved for design problems only                                                                                                                                                                                                                                                                                                                                                                                                                                   |

**In-place heap-sort exception (`trophy-shelf` + `shelf-rank` only):** The generic graded
trophy shelf models push/pop, but heap sort keeps the array itself. For an extraction
scene, fold its active prefix into a connected parent-child rack and keep the fixed
sorted tail attached to the same base behind a divider. A parent is at least as large
as either child; a heap is not a globally sorted ramp. The performer's hand re-ranks
the replacement root by sifting, with no overflow bin or separate output bench. An
earlier straight input rail may appear as a time record when the exact example is the
teaching target; it is not another active array. This exception does not alter other
priority-queue rooms.

One setting per room; a second structure appears as furniture inside it, never as a
second room. **Nesting rule:** nested structure furniture is built at working scale within
the anchor's reach, and one object physically ties it to the anchor's action (the tag from
the cabinet in the window performer's hand; the chip on the top plate matching Badger's
next cell) — furniture on a far wall is decoration (§8) and spends its element for nothing.
One technique overrides this table: **topological sort takes the bike
stand, not the Graph row** — see §5a.

**Locus rule — one address per room.** Rooms sharing an anchor and setting type must
differ **architecturally**: vary the window view, wall material, room shape, and era so
each room is a distinct place, not a re-dress of the last one. Within a course, imagine
the rooms as stops along one walk through the same house — neighbors share a hallway,
not a layout. (This carries the per-problem memory load; the oddity alone cannot, §8.)

### Implementation props — furniture that shows the code's shape

The settings above give each structure its silhouette; these props give it its **boundary
internals and loop scalars** — the guards, flags, temporaries and shapes a student actually
writes (`if not node`, `dummy.next`, `best = max(best, x)`, `continue`). Every prop is an
ordinary object that belongs in its room, rides under the setting or beacon named in its
row, claims exactly one code idea, and is never a second focal action (§13
Implementation-props law). **Helper staging is handless:** the anchor's own hands carry the
one verb (§9), so a prop shows a _state_ — a lid open, a peg at a height, a chip on a plate
— never a second hand at work. Density is counted per §1.6: a state of existing furniture
is free; a new surface or a nested structure costs one. A prop that needs a label to be
understood fails §1.3 and is cut; a prop that is a second meaning for an object already
reserved (§3.5 prop reservations) fails §1.7 and is cut. Ids are spec vocabulary
(`props:` in the room spec, §10) and prompt vocabulary (the `[MODIFIERS]` block, §12),
never caption text.

**Per-setting internals** — the structure's own boundary cases, in its own furniture.

| Prop (`id`)                   | Room(s) it belongs in                                                                                                  | Code idea it shows                                                    | Staging (drawable, wordless)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | What the student infers                                                                                                 | Density cost                                                |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `map-bare-tag-vs-keyed-tag`   | Entry-hall key cabinet (hash map / set), under the setting — read by `magnifying-glass` or by the anchor hanging a tag | set vs map vs counter — which structure to declare                    | On the pegboard: a **SET** hangs the cabinet's numbered tag alone on its hook, nothing under it; a **MAP** hangs a small cloth pouch or fob beneath the tag on a short cord (knots or pebbles ≤4 = the value); a **COUNTER** stacks identical tags on one hook (2–4, the hook may bow — the pile is the count). One of the three per room, stated in the spec. Never a brass key or a round blank tag (both the booking board's); stacked tags live on the map furniture — twins (duplicate detection, §3.3) live in the DATA group | `seen.add(k)` / `d[k] = v` / `cnt[k] += 1`                                                                              | free (the cabinet's own tags)                               |
| `bare-hook`                   | Entry-hall key cabinet                                                                                                 | a map miss / a failed membership test                                 | The performer's hand on one EMPTY hook among hung ones, a tag in the other hand poised to hang (miss, then insert) — or an open palm over the bare hook with nothing to hang (pure lookup miss) — under `magnifying-glass`, the lens an inch from the bare hook; hooks around it hung as normal; no static, no doorway — emptiness is the bare hook (§6)                                                                                                                                                                            | `if x not in d: d[x] = …` — check, then insert; the seen-set's first sighting                                           | free                                                        |
| `queue-two-counters-deque`    | Ticket hallway (queue)                                                                                                 | a deque — serve or add at either end                                  | The same rope-line with a serving counter at BOTH ends and the rope open at both ends, 2–3 distinct canonical lineup members facing whichever counter serves them; a plain queue keeps one counter and one open tail rope. Only when the deque itself is the held structure (circular deque, hit counter); a monotonic deque / sliding-window maximum stays the height lineup + `taller-arrival` (Stack row)                                                                                                                           | `collections.deque`: `popleft` / `appendleft`, `pop` / `append`, all O(1)                                               | free (setting variant)                                      |
| `dummy-ring`                  | Chain workshop (linked list), under `re-link`                                                                          | a dummy head node                                                     | Ordinary chains hang straight from plain ceiling hooks; a dummy head is a blank starter ring — oversized, plain, unmarked, of a different dull metal — between the hook and the first real link, carrying nothing (never a tag, tile or value); the performer's hands stay on the live link below it; in a merge the growing chain is clipped link by link onto an empty starter ring                                                                                                                                               | `dummy = Node(); dummy.next = head; … return dummy.next` — no special case at the front                                 | free (chain furniture)                                      |
| `carabiner-saved-next`        | Chain workshop, under `re-link` (reversal)                                                                             | save `next` before rewiring                                           | A plain snap-hook on a short wrist cord clipped to the link just AHEAD of the live link, so the rest of the chain hangs from the performer's wrist when the live link is unclipped; the wrist cord is the tell — dull metal, no colour call-out, one clip; never in a doubly-clipped chain room, never on a board, never across a branch mouth                                                                                                                                                                                      | `nxt = curr.next; curr.next = prev` — hold `next` in a temporary or lose the rest of the list                           | free (in the performer's hand)                              |
| `list-link-size-sorted`       | Chain workshop                                                                                                         | list values; sorted lists; merge by the smaller head                  | Links differ in SIZE (bigger link = greater value); a sorted list is a chain graded small-to-large down its length; at the merge instant two chain heads are held side by side and the smaller is being clipped on (`re-link`'s appraisal instant)                                                                                                                                                                                                                                                                                  | `if a.val < b.val: take a` — compare heads, clip the smaller, advance that pointer                                      | free (the DATA group, §6)                                   |
| `rail-end-cap`                | Stairwell landing (tree), under the depth-scale body or `split-staircase`                                              | null child / base case                                                | At a landing with no child on one side the handrail ends in a rounded cap on a short newel post with plain floor beyond — no flight, same wood, plainly lit; a leaf is a landing capped on both sides; never dark, roped or folded (the discarded flight), never boarded (trap door), never striped (barrier)                                                                                                                                                                                                                       | `if not node: return 0 / False / None` — the recursion's bottom                                                         | free (part of the staircase)                                |
| `landing-niche-value`         | Stairwell landing                                                                                                      | `node.val` — the value compared at the node                           | Each landing has a small wall niche or sill at chest height holding one countable group (≤4 pebbles, or one numeral tile when values must be read); the `split-staircase` performer's head tilts from the niche to the chosen flight; the target rides on the chest tag or open palm (§3.2)                                                                                                                                                                                                                                         | `if target < node.val: go left else go right`                                                                           | free (it is the DATA group)                                 |
| `graph-clusters-components`   | Detective case room (graph)                                                                                            | connected components — the outer loop over unvisited nodes            | Photos strung in two or three separate clusters with bare cork between them; the owner or performer works one cluster, the others untouched (their photos face out, `corkboard-photo-flip`)                                                                                                                                                                                                                                                                                                                                         | `for node in nodes: if node not in seen: count += 1; dfs(node)` — restart the walk per component                        | free                                                        |
| `corkboard-photo-flip`        | Detective case room                                                                                                    | visited set over graph nodes                                          | Photos already reached are turned face-to-the-board on their pins, blank grey backs out, strings still attached; unreached photos face out; the one being visited is half-turned under the hand; no chalk, no glow; on a tiled floor the equivalent stays the flipped tile                                                                                                                                                                                                                                                          | `if v in seen: continue; seen.add(v)`                                                                                   | free (the §3.3 visited modifier's corkboard staging)        |
| `edge-list-on-the-desk`       | Detective case room                                                                                                    | build the adjacency list from the edge list before traversing         | On the desk below the corkboard a loose stack of photo pairs, two photos clipped together = one edge (the input); some pairs already pinned up as photos joined by string; no hand on them — the board's strung photos are the hand-off (§2 depth stations)                                                                                                                                                                                                                                                                         | `adj = defaultdict(list); for u, v in edges: adj[u].append(v); adj[v].append(u)`                                        | free (the staged DATA)                                      |
| `skirting-bounds`             | Tiled floor room (grid); the maze over it                                                                              | bounds check                                                          | The checkerboard stops one hand's width short of every wall; a plain continuous wooden skirting strip runs round the room at floor level; the walker's (or Badger's) next step toward a wall lands on the skirting and the foot is held back. Pantry / bench variant: the run ends flush at the wall — the wall is the bound, no gesture                                                                                                                                                                                            | `0 <= r < R and 0 <= c < C` — the neighbour check fails off-board                                                       | free (part of the floor)                                    |
| `laid-over-tiles`             | Tiled floor room, under `tile-march`                                                                                   | simulate into a copy vs in place                                      | Copy-based simulation: the marcher carries a short stack of fresh tiles on the hip and lays one OVER each processed tile — laid tiles sit a tile's thickness proud with the old tile's edge showing beneath; in-place rooms flip instead; the same crisp boundary at the heel                                                                                                                                                                                                                                                       | `new = [row[:] for row in grid]` — read the original board while writing a fresh one (Game of Life), or mutate in place | free (part of the march)                                    |
| `checker-chip-state`          | Tiled floor / maze, with any nested container                                                                          | a grid position stored as a value                                     | Whenever a grid cell must be stored it appears as a palm-sized blank square chip patterned like the floor's own checker (in a rope-line hand, on a plate, hung as a tag, in a jar), so the eye matches chip to tile; the chip is patterned like the floor, never cut out of it (no drained tiles — Mr. Null's)                                                                                                                                                                                                                      | `queue.append((r, c))` / `seen.add((r, c))` / `memo[(r, c)] = …`                                                        | free (part of the DATA group)                               |
| `trie-closed-box-end-of-word` | Wall of nesting drawers (trie)                                                                                         | end-of-word flag                                                      | Inside an open drawer, beside its smaller inner drawers, one small plain closed box sits on the drawer floor; a drawer may hold the box AND inner drawers (a word that is a prefix of another); a drawer with inner drawers and no box is a prefix only; a drawer opening onto bare wood with no smaller drawers is the branch's end (§6 emptiness law); no markings on the box, never a basket, no ribbons                                                                                                                         | `node.is_end = True` on insert; `search` returns `node.is_end`, `startsWith` ignores it                                 | free                                                        |
| `board-loose-slat-tray`       | Hotel booking board (intervals)                                                                                        | the unsorted input and `intervals.sort(key=start)` before the sweep   | A shallow tray of jumbled coloured slats at the door-side depth station, no hand on it; the board beyond already holds its slats laid in order along the ledges — the hand-off is the empty place on the tray matching the last slat laid                                                                                                                                                                                                                                                                                           | `intervals.sort()` first; then the sweep or merge on the sorted run                                                     | free (the slats are the DATA group)                         |
| `stream-k-trough`             | Conveyor — the parcel slot (stream)                                                                                    | a fixed-size window over a stream                                     | The belt runs through a flat troughed section with exactly k parcel-sized depressions (k ≤ 4); the newest parcel has just dropped into the near depression and the oldest is tipping off the far end down a floor chute; flat, no upright frame (frames are `sliding-window`), no size order, no bin (a bin below a shelf is the heap's). The same idea in the pantry is the turntable (`lazy-susan-ring-buffer`) — the setting decides                                                                                             | `q.append(x); if len(q) > k: q.popleft()` — keep the last k; the running sum adjusts by the one that fell off           | free (part of the conveyor)                                 |
| `peek-flap`                   | Conveyor — the parcel slot                                                                                             | `peek()` vs `next()` / `hasNext()`                                    | The slot's rubber flap propped up by the anchor's own fingertips so the next parcel is fully visible in the opening but still beyond the threshold; the parcel just taken in the near hand; an empty opening under the propped flap = `hasNext()` false                                                                                                                                                                                                                                                                             | the iterator exposes the upcoming element without advancing                                                             | free (the slot already exists)                              |
| `string-type-case`            | Compositor's bench (string)                                                                                            | a fixed-size frequency array indexed by character, vs a hash map      | A flat wooden type case — a shallow tray of many identical small compartments in a fixed grid — lying on the bench; identical tiles stacked in some compartments (taller stack = more), most compartments visibly empty, every compartment present whether filled or not; Buffer takes or drops tiles from it; never free-standing, no hooks, no tags, no nesting, no levers. The same idea in the pantry is `pigeonhole-bucket-rack` — the setting decides                                                                         | `cnt[ord(c) - 97] += 1` — every slot pre-allocated, indexed by the letter                                               | free when it hosts the frequency piles (§3.3); +1 otherwise |
| `spacer-blanks`               | Compositor's bench                                                                                                     | delimiters                                                            | Blank, slightly lower spacer tiles sit in the rail wherever a word ends; Buffer steps over them without touching them (Valid Palindrome's flat punctuation tiles are this form)                                                                                                                                                                                                                                                                                                                                                     | `s.split(' ')` / `if not c.isalnum(): continue`                                                                         | free (part of the tile rail)                                |
| `lazy-switch`                 | Breaker panel (segment tree) — structure-star under `magnifying-glass`                                                 | lazy propagation                                                      | One large upper switch on the tiered panel stands thrown while the smaller switches it governs beneath it still hold their old positions — visibly disagreeing with their parent; the lens or hand is NOT on that upper switch but on a lower switch elsewhere being read, so the inconsistency is a standing state, not a flip mid-motion; a non-lazy panel shows every span consistent                                                                                                                                            | store the pending update at the node; push it down only when a child is next visited                                    | free (part of the panel)                                    |
| `drag-scuffs`                 | Union-find — the `family-table` (§3.2)                                                                                 | union by size / rank                                                  | The two butted tables visibly unequal; short straight drag scuffs from the smaller table's legs end at the seam, the larger sits undisturbed with its head chair; the performer's hand flat on each; scuffs only under the small table, nowhere else on the floor                                                                                                                                                                                                                                                                   | `if size[a] < size[b]: swap` — the small set's root points at the big one; the tree stays shallow                       | free (part of the table staging)                            |
| `plate-and-lid`               | Stack — the plain plate tower (§5)                                                                                     | matching pairs on a stack                                             | Openers arrive as plates and are stacked (push); closers arrive as lids sized to one plate: a lid that fits the top plate seats on it and both go together onto a finished tray (pop); a lid that does not fit the top plate is held back against the chest (the §8a invalidity recoil — no Mr. Null, not positional); the bare trivet or table-top shows when the stack empties; no size order across the plates, no hand lifting plates; the finished tray is never a basket                                                      | `if stack and match(stack[-1], c): stack.pop() else: stack.append(c)`; answer = stack empty at the end                  | free (part of the DATA group)                               |
| `bench-slot-lever-lip`        | Workshop bench (design), under `open-machine`                                                                          | the public API as the machine's few controls; internals as structures | The machine's front carries one control per public method — a feed slot or hopper (put / add), one plain lever or crank (get / pop), a delivery lip where the returned piece rests (the return value) — at most three, each a different shape, no dials; the open panel beside them shows the miniature hooks / plate tower / rope-line / chain that serve them, with a visibly fixed number of hooks or slots when the design has a capacity                                                                                       | the class skeleton — `put()`, `get()`; `capacity` = the fixed hook count (`if len(d) > cap: evict`)                     | free (part of the open-machine kit)                         |

**Cross-setting code-structure props** — the loop body's scalars and shape, usable in any
room whose data carries the furniture named.

| Prop (`id`)                                          | Room(s) it belongs in                                                       | Code idea it shows                                         | Staging (drawable, wordless)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | What the student infers                                                                               | Density cost                                                                         |
| ---------------------------------------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `cross-empty-slot`                                   | Every slot-bearing setting                                                  | None / a missing value — the slot exists but holds nothing | **The emptiness law (§6):** emptiness is always the slot's own bare shape, lit and textured like its neighbours — an empty bin (lid open, no hand near it, no matching item anywhere in the room — never the greedy gap), a bare hook, a chain's last clip hanging open, a landing whose rail runs on capped, a drawer opening onto bare wood, the stack's bare trivet or table-top; never static (Mr. Null), never darkened except for the small known-empty array-cell recess (§6), never roped / folded (the rejected flight), never boarded (trap door), never a glow change                                                                                                                                                                                                                                                                                                                                                                                  | `if x is None` / `if k not in d` / `if not node` — a guard on the empty slot before touching it       | free (a state of existing furniture)                                                 |
| `high-water-peg` (absorbs `cross-best-so-far-stool`) | Pantry / locker wall; height lineup; any room with a run of compared values | best-so-far / running max or min, updated inside the loop  | **Numeric best:** a plain wall post or door-jamb beside the run with ONE sliding peg at the height of the best value already passed (riding low for a running minimum; at the floor before the first item = `-inf`); no hand on it, no notches beyond 4, no tag, no numerals; never in a booking-board room (its brass rod is the sweep), never a rod on a pedestal under the magnifying glass. **Object best** (the longest tile run, the heaviest parcel): a plain low stool or saucer at the performer's free side holding exactly ONE item of the data kind, set down, never in hand, no second slot, no bin beneath (a one-slot ledge with a bin is the k = 1 trophy shelf), no size-ordered row anywhere in the room (a gap in a graded row plus an item set aside is `greedy-grab`'s silhouette); never duplicate a live value already carried on a `rolled-sheet` clipboard, never a basket or vessel | `best = -inf; for x in run: best = max(best, x)`; `return best`                                       | free (furniture at the edge of the data run); the stool +1 only if it must sit apart |
| `under-arm-temp`                                     | Pantry / locker wall; compositor's bench; tiled floor                       | the temp variable of an in-place swap                      | One item from the run tucked under the performer's arm (hands free of it) while the hands slide the other item into the first item's vacated slot — two bins disturbed, one empty, one mid-fill; no graded row; no item in a closed hand (one gap plus one held item is `greedy-grab`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `tmp = a[i]; a[i] = a[j]; a[j] = tmp` — in place, no second array                                     | free (the data group and the performer's body)                                       |
| `output-bench`                                       | Pantry; compositor's bench; trophy shelf (its output row); conveyor         | a result collection built up, vs in-place editing          | A plain second surface at the deep / light end holding finished items in ARRIVAL order (visibly ungraded), the newest being the one in the anchor's working hand — no second hand setting down, no hand-off prop, no separate station (it is the answer assembling, not a second phase, §2); in-place rooms have no second surface — changed things stay in their bins or tiles. On the compositor's bench the output is a flat tray of set tiles — never a second rail (any shorter second rail is Buffer's pattern rail); a single piece on the design machine's delivery lip is a returned value, not a collection; never a basket                                                                                                                                                                                                                                                                | `res = []; … res.append(x); return res` — versus `a[i] = …` in place when no bench exists             | +1 when a new table is added; free where the setting already has a surface           |
| `open-lids-behind`                                   | Pantry / locker wall (lidded bins)                                          | the processed prefix of the array                          | Bins behind the performer have their hinged lids flipped up and resting against the wall; bins ahead are lidded; the boundary sits at the performer's hip; lids stay full (no greedy gap), no footprints — the §3.3 visited modifier's pantry staging, and the base the three lid props below ride on                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | indices `< i` are done, `>= i` untouched — the loop has a past and a future in frame (§9 freeze rule) | free (part of the bin run)                                                           |
| `lidded-run-ahead`                                   | Pantry / locker wall; trie drawer wall (shut drawers)                       | early return / `break` once found                          | The performer has stepped off the run line toward the room's light with the found item raised in one hand (success face, §8a), its bin open and empty behind; everything behind carries the visited mark (lids open / drawers open), everything ahead is untouched — the run visibly unfinished; head up, the other hand not reaching for anything, no footprints, no extra bag; never turned toward the entry wall (the camera, §9)                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `for x in run: if ok(x): return x` — the loop exits at the first hit; the rest is never examined      | free (lids belong to the bins)                                                       |
| `skipped-lid`                                        | Pantry / locker wall; trie drawer wall                                      | `continue` / a conditional skip inside the loop            | Exactly one bin left lidded (or one drawer left shut) between opened ones BEHIND the performer — walked past, never opened — the performer already at a later bin; never the door-end head of the run (it would read as a sentinel), never on the tiled floor (tile-march needs a crisp boundary), never on the pegboard                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `for x in run: if not cond(x): continue; …`                                                           | free                                                                                 |
| `adjacent-hands`                                     | Pantry; height lineup; compositor's bench                                   | adjacent-pair comparison                                   | The performer with canon arms, one hand on each of two TOUCHING bins or tiles (or standing beside two neighbouring canonical lineup members), eyes on the pair; bins behind already handled (lids open), bins ahead closed; spec notes state "adjacent pair, not two pointers" — never `long-arms` (a span), never a frame                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `for i in range(n - 1): if a[i] > a[i + 1]: …` — a sliding pair, not a span                           | free                                                                                 |
| `armful-batch`                                       | Conveyor; ticket hallway; workshop bench                                    | batch / chunk processing vs one at a time                  | The performer lifting an ARMFUL of parcels or items off the slot or counter at once, the next armful massed behind with a visible gap between groups; one-at-a-time rooms show a single item in hand and the rest still in line; for chunked processing in stream, queue and design rooms only — a BFS level is always Gigabyte's ring, never an armful                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `while q: for _ in range(len(q)): …` — a chunk consumed per outer iteration                           | free (performer + data)                                                              |
| `lashed-pair`                                        | Trophy shelf (heap entries); pantry; conveyor; ticket hallway objects       | a pair / tuple carried as one value                        | Two visibly DIFFERENT objects lashed together with one short slack knotted loop of cord (shorter than a hand) and handled as one unit — on a shelf slot, in a hand, on a bench; the graded member sets the order; never taut, never on the floor, never on a board; never tag-to-tag (Two Sum's knotted tags stay that room's oddity, §11) and never on a hook (a tag with a pouch on a hook is the map entry — location decides); for a heap of (count, key) the trophy wears a duplicate of its cabinet tag lashed on while the tag on its hook stays hung                                                                                                                                                                                                                                                                                                                                         | `heap.push((key, payload))` — the structure stores a tuple and compares on one member                 | free (part of the staged data)                                                       |
| `two-end-vessels`                                    | Pantry / array run                                                          | two accumulating passes from opposite ends                 | The running-total vessel appears twice: one identical graduated vessel standing full at the far end of the run (the finished pass) and one in the performer's free hand filling from this end (the current pass), their fills mirrored; rides with the accumulation modifier (§3.3), never a basket, never a second DATA group                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `prefix[i]` built left → right and `suffix[i]` right → left, combined per index (product-except-self) | free (the modifier's own prop)                                                       |

**Auxiliary & compound structures** — a second structure nested as furniture under the §5
nesting rule (working scale, within the anchor's reach, one object tying it to the anchor's
action), each costing its element unless it replaces the setting's own furniture.

| Prop (`id`)                   | Room(s) it belongs in                                                                                      | Code idea it shows                                                                | Staging (drawable, wordless)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | What the student infers                                                                                                                                    | Density cost                                                                                |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `next-cells-plate-tower`      | Partition maze over a grid or graph, with Badger                                                           | an explicit stack for iterative DFS                                               | A plain plate tower (≤4 plates, no size order, no bin, no hand on it) on the floor at the mouth of Badger's current tunnel; each plate carries one palm-sized checker chip (`checker-chip-state`) taken from an untouched branch mouth; the top plate's chip matches the next open cell ahead of his pickaxe and sits proud — seated, never lifted (the §5 lift is the stack-as-setting's alone; this room already has its oddity, §8); chips of trenched cells lie discarded beside the tower; Badger's hands stay on the pickaxe (the §14 open slot) | `stack = [start]; while stack: cell = stack.pop(); mark; for nb in neighbours(cell): if nb not in seen: stack.append(nb)`                                  | +1 (nested structure furniture)                                                             |
| `two-plate-towers-queue`      | Workshop bench (Implement Queue using Stacks) — miniature inside the open machine; or the plain stack room | a queue built from two stacks with the amortized pour                             | Two plain plate towers side by side inside the open panel, plates rimmed with 1–4 countable dots; the in-tower receives on top; one plate mid-air moving from the in-tower's top to the out-tower's top so the out-tower's dot order reads reversed; the out-tower's base bare except the landing plate (it refills only when empty) and its top plate the one being served; no size order, no lift                                                                                                                                                    | `push: inn.append(x)`; `pop: if not out: while inn: out.append(inn.pop()); return out.pop()`                                                               | free (machine internals); +1 staged beside the stack room's tower                           |
| `lazy-susan-ring-buffer`      | Pantry (array)                                                                                             | circular buffer / modulo indexing                                                 | A round wooden turntable of identical bins on the pantry table, smooth toothless rim (teeth are gears); one fixed wooden stop on the table edge marks the head (a second stop in a different wood marks the tail for a circular queue); frozen mid-turn with one bin under the head stop — the bin being read; only for circular-buffer / modulo rooms — rotated-array search keeps the straight run and its corner-wrap oddity (§8): a room uses the turntable or the wrap, never both                                                                | `idx = (head + i) % n`; `tail = (tail + 1) % cap`; full when `(tail + 1) % cap == head`                                                                    | free when it replaces the straight bin run as the setting's furniture; +1 nested beside one |
| `pigeonhole-bucket-rack`      | Pantry (array) — counting / bucket arrays                                                                  | index-by-value: bucket sort, counting sort, top-k by frequency buckets            | The bin run itself used as buckets: items dropped into the bin whose POSITION is their value or count, so some bins hold piles and others stand empty; beside it the `output-bench` onto which bins are being emptied in order, the emptied bins' items already lined up on it; no hooks, no tags, no nesting, no size order on the run itself (the same idea on the compositor's bench is `string-type-case` — the setting decides)                                                                                                                   | `buckets[key].append(x)`; `for b in buckets: out.extend(b)` (or reversed)                                                                                  | free when it replaces the straight run; +1 nested beside one                                |
| `prefix-vessel-row`           | Pantry (array)                                                                                             | a stored prefix-sum array (vs the single running vessel); range sum by difference | A shelf above the bin run carrying the empty base jar P[0] and one transparent jar per accumulated prefix; for nonnegative input only, fills never decrease door → light (no steam, no frost — those are `too-hot-too-cold`'s; no hand pouring); a range query = two jars lifted side by side, their level difference the answer; no DP-direction performer in frame (a solved grid within that performer's reach is the DP table, §6); never a basket; the third staging of the vessel family (§3.3 running total). The pictured rising-fill variant requires nonnegative contributions; signed input needs a reviewed visible signed representation and must not be silently shown as increasing fills                                                                                                                 | `P[0] = 0`; `P[i+1] = P[i] + a[i]`; `sum(l..r) = P[r+1] - P[l]`                                                                                                | free — a second DATA group under §6's values-are-the-insight clause                         |
| `memo-jars-on-the-works`      | Recursion — gear nest nested as furniture, with a top-down `big-head` anchor                              | memo lookup before the recursive call; the table keyed by the call's argument     | The memo jars (the §6 table of earlier answers) stand on the machine's housing ledge, one jar per gear level — one per level even when the train forks — each jar the diameter of its gear; the top-down performer's enlarged head and finger on the full jar mark the level already known; the gears keep meshing untouched behind it. Bottom-up tabulation has no gears: identical jars alone in the bin run, filled from the base, with the performer's waist-to-sole lower body exactly three times the waist-to-crown upper part with face/head and chest reduced to about 50% of canonical scale                                                               | `if n in memo: return memo[n]; memo[n] = f(n-1) + f(n-2); return memo[n]`                                                                                  | gear nest +1 (nested furniture); the jars are the DATA group                                |
| `drawer-depth-matches-trench` | Partition maze (tiled floor) with the trie drawer wall nested on a side wall — Badger anchors              | DFS carrying a trie node; prune when the child is missing                         | A stack of nested drawers pulled open to exactly the depth of Badger's trench — one open drawer per trenched tile, the innermost open drawer holding the tile that matches his next cell; a corridor whose matching drawer opens onto a bare bottom with no smaller drawers ends at his chalk X (the empty drawer is `cross-empty-slot`, never a barrier)                                                                                                                                                                                              | `dfs(r, c, node): nxt = node.children.get(board[r][c]); if not nxt: return; …`                                                                             | +1 (nested structure furniture)                                                             |
| `two-mirrored-shelves-median` | Trophy shelf (heap)                                                                                        | two heaps (max-heap lower half, min-heap upper half) kept balanced                | Two trophy shelves back to back, their top slots at the same height side by side at the centre; the left shelf's trophies grow toward its top slot, the right shelf's shrink toward its top slot; both hold the same count (or one more); the `shelf-rank` instant is lifting the top trophy off the fuller shelf onto the other's top slot                                                                                                                                                                                                            | `heappush(low, -x); heappush(high, -heappop(low)); if len(high) > len(low): heappush(low, -heappop(high))`; median = `-low[0]` or the mean of the two tops | free as one double-sided unit (the setting); +1 as a second separate shelf                  |

**Versioned amendments woven into the rows above — not props, never listed in `props:`:**
`list-double-clips` — each link carries two clips, one up to the link above and one down
to the link below, only when the spec declares a doubly linked list (`node.prev` exists:
O(1) unlink from the middle, the LRU list); a singly linked chain keeps one clip per link
pointing down only; full-size workshop chains only, never the miniature machine chain (§5
Linked list row, `re-link`). `gear-two-smaller-wheels` — a wheel may drive one or two
visibly smaller identical wheels; the count is the number of recursive calls per frame
(`return f(n-1) + f(n-2)`, `dfs(left); dfs(right)`); forking nests ≤3 levels (≤7 wheels),
meshed, unmanned, one turn direction, every smallest wheel stamped `1` (§3a rule 2).
`miniature-chain-inside-the-machine` — inside the open panel only: a miniature hook row and
a miniature chain, each tag tied by a short cord to one link; the near-end link being
unclipped and re-clipped at the far end (move-to-front), the far link hanging over a small
bin (evict); never in a hand, never outside the machine, no gears (§5 Design row,
`open-machine`); the student infers `node = d[key]; unlink(node); push_front(node)` and
`if len(d) > cap: evict(pop_back())`.

**Rejected on review, recorded so no author re-derives them:** a crate or missing tile for
a blocked cell (blocked cells are the maze's panels rising from those tiles); an arrowhead
on a corridor lintel (light alone speaks at the junction, §3b); progress running from the
light back toward the door for a backwards loop (depth is phase order, §2 — the reversal
modifier's turned-about row carries it); a sentinel bin or block at a run's end; a ribbon
on a drawer knob; a second rail for string output; saucers graded inside a plate tower; a
rack of size-graded objects for a deque; a coin, latch or tied ribbon for end-of-word;
finger-counting; a clothespin cursor; parent-pointer arrows on the floor.

---

## 5a. Mandated Analogies — figures that ride along with a technique

A handful of techniques are bound to **one fixed figure**. Where the technique appears, the
figure appears: in the room, in the spec notes, in lesson copy, in narration, in the render
prompt. These override the §5 lexicon and are never traded for a fresher image — the point
is that every learner meets the same picture every time. **Beacons are binding the same
way** (§3.2): the enlarged head is top-down memoization and the enlarged lower body is
bottom-up tabulation in every medium, the booking board is the sweep,
the hot-and-cold midpoint is binary search — no rival picture, ever.

### Topological sort → **building a bicycle from the ground up**

> **Find your wheel first, take care of it, then the next level.**

That sentence is the canonical phrasing. Whenever we refer to topological sort — anywhere,
in any medium, however briefly — the bicycle build comes with it.

**Setting.** A **bike assembly stand**: a half-built bicycle clamped in a repair stand, its
finished parts already mounted, its unbuilt parts laid out on the floor around it, each
loose part strung to the parts it cannot be built without (taut string + paper arrowheads,
the graph's direction cue from §5). The bike stand replaces the detective case room for
these rooms; photos and pinned string become parts and cables.

**Why it teaches the algorithm.** You cannot mount anything onto a part that isn't finished
yet, so you start on the ground: you find the **wheel** — the one piece waiting on nothing —
you true it, tension it, take care of it _completely_, and only when it is done does the
next level become buildable. Wheel → hub and fork → frame → drivetrain → handlebars. Each
part is a course, each string a prerequisite, and the ground-up build order **is** the
topological order.

**Bindings** (use these exact mappings):

| Algorithm                | Bike                                                                                       |
| ------------------------ | ------------------------------------------------------------------------------------------ |
| In-degree 0              | A part with no string still pulling on it — the only thing your hands may pick up          |
| Processing a node        | Finishing that part and mounting it; its strings go slack                                  |
| Freeing a dependent      | The slack string letting the next part off the floor                                       |
| Kahn's layer / BFS round | One tier of parts becoming mountable at once — a whole level of the bike                   |
| DFS post-order variant   | Chasing one part down to the wheel, then mounting on the way back up                       |
| Cycle (no valid order)   | Parts strung in a closed loop, each waiting on the next — the bike that can never be built |
| The answer               | The build sequence itself, ground up                                                       |

**Prose rule.** In room notes, lesson text, transcripts, video narration, and the prompt's
`[SETTING]` line, say the bicycle — never "the dependency order" alone. Do not substitute a
different analogy (no assembly line, no recipe, no course catalog, no morning routine): a
second picture for the same idea costs the learner the locus.

**Cast & interference.** §3–§4 still decide the anchor — **Gigabyte** for Kahn's / BFS
layers (his ripple lifting one tier of parts at a time), **Badger** for the DFS post-order
variant (tunneling down to the wheel, mounting on the way back) — consistent with the
owners. The bike is furniture, never a vehicle: it stays clamped in the stand, half-built,
unridden, with no skid marks.

---

## 5b. The House & the Route — what makes this a memory _system_

A room encodes one problem. A **palace** is rooms in a fixed order you can walk. Without the
walk, 381 rooms are 381 islands and nothing indexes them — so the route is part of the
grammar, not a product decision.

**The building.** One continuous house. A **course is a wing**, a **topic is a floor**
(one hallway), a **problem is a room off that hallway**, in catalog order. The bike stand,
the stairwell, the gearworks are rooms in it — not separate worlds.

**The address is frozen.** Every room carries a `locus` id — `wing/floor/door` — assigned
once, at authoring, and **never renumbered**. Renders, SRS records, and cross-repo scene
ids key off it. A problem added later takes the next door at the end of its hallway even if
that breaks catalog order; reordering doors invalidates everyone's memory of the walk, so it
is never done. A retired problem leaves its door **bricked and numbered** — the walk keeps
its rhythm.

**The corridor is the transition.** Each spec names `from` and `to` (the neighboring
loci). A floor's hallway has one continuous feature — the runner carpet, the window rhythm,
the wall material — so the walk feels contiguous and the floor itself is recallable. The
corridor holds no data and no oddity: it is breathing room between two memories.

**Neighbor contract.** Adjacent rooms must differ architecturally (§5 locus rule) _and_ must
differ in register where suitable, otherwise in intensity or light-shape (§8a), _and_
**must not star the same
human** (§3.4 casting variety — owners may repeat, since a BFS hallway is Gigabyte's by
necessity; the humans around him change; the depth-scale body counts as starring) _and_
**must not repeat the reaction family** of either neighbor (§8a(c): a surprise-family
reaction next to a surprise-family reaction fails; an exemption room counts as "none" and
may not sit beside another exemption room) — a learner walking the hallway should feel the
rooms change. **Beacon variant rotation:** adjacent rooms that share an anchor must use a
different host of that beacon — a different narrowing-place device (shower / coffee / oven
/ heat lamp / thermostat / graded vessels) and opposite hot-cold polarity for
`too-hot-too-cold`; a different machine (clock / lift / press / mill / music box) for
`gear-nest`; a different ordered collection (boxes / books / tools / appointments) for the
sorting modifier; a different maze material for Badger and floor material for Gigabyte; a
different object class for `greedy-grab` and `shelf-rank`; the spec records `variant:` on
the anchor. The lantern corridor junction (§5) is the one place a corridor is itself a
room: its corridors are still walls, not doors to other problems.

**Retrieval runs in route order** (§15): you don't search for a room, you walk to it.

---

## 6. Data Staging

The problem's data appears as physical objects the characters handle — or, when values are
what the solution compares, as **people**:

- **Derived-result ledger.** Before drawing a ranked, counted, or bounded example,
  record its exact input, comparison rule, boundary convention, and expected output in
  the variant prompt. Compute each visible intermediate result from that same input:
  squared distances must agree with nearest-first order, repeated values with hook
  heights and bucket addresses, capped piles with the scale total, and lifespan
  endpoints with the active population. After any image edit, check the whole ledger
  again; a corrected label cannot leave the physical order or selected answer wrong.
  Reject a visually attractive plate if its objects imply a different result.
- **Impossible-state witness.** When a room shows an unreachable amount, dead end,
  failed match, or other impossible state, derive that failure from the same visible
  input used for its successful example. Check every displayed denomination, edge,
  letter, and bound before approving the image. An apparently impossible state that
  the staged input can actually reach is a semantic error, even if the algorithmic
  caption is correct. Keep any alternate counterexample explicitly separate from
  the staged input.
- **Boundary-search witness.** For every ordered search scene, record the search
  domain, the tested middle value and key, the comparison result, the discarded
  side, and the returned candidate in one worked snapshot. When the search is over
  possible answers rather than input positions, make the trial value and feasibility
  count distinct from the data objects. For lower and upper bounds, place gates at
  the first qualifying and first nonqualifying positions; if sorted values carry
  original indices, keep those indices attached and return the qualifying original
  index. Reject a room if its body action, gate, or answer selects a different side.
- **Stable-input oddity.** An impossible motion may expose a comparison or boundary,
  but it must not silently add, delete, reorder, or relabel the fixed input in the
  frozen scene. Keep any transient ghost, echo, or prospective output visually
  separate from the physical input; count only the physical objects when checking
  the worked answer. An algorithm that really mutates its input may show the before
  and after states only when their phase boundary is explicit.
- **One staged group** per room (two only when the values themselves are the insight).
  Prefer **countable over readable**: three knots on a strap beats a numeral "3". A
  new room may stage **up to six input objects** as one coherent group, especially when
  the action distinguishes a pair from the other candidates. Every added item must have
  a role in the same input, a stable position, and enough space to read at the published
  crop. A larger visual count is not permission to invent a different answer: derive
  added values from a valid extension of the example, verify the target and uniqueness
  constraints, and record the extension in the variant spec. Prefer 3–4 items when six
  would hide the anchor, violate a constraint, or create a false solution. **A sorted run**
  (the sorting modifier as a naturally ordered collection) may hold more than four items
  when its _order_, not its count, is the point — grade them by size so no counting and no
  reading is needed; numerals on a run are capped at six, and only when the values must
  be read.
- **People as data.** A **height lineup** (§3.2 `height-lineup`, the lexicon's one data
  cue) stages values with **2–3 distinct canonical humans**, chosen from Tya, Dex, Ness
  and H. Every person keeps the exact face, hair, costume, accessories and palette from
  the supplied character sheet; identity never carries algorithm meaning. They stand in
  one straight grounded row; **height is the value** (taller = greater), with the
  **rightmost person shortest and every person taller moving left**, so right-to-left
  reads small → large without numerals; posture reads the event (waiting, yielding, stepped-aside;
  §8a). A `taller-arrival` or `shorter-arrival` may add one different canonical human at the exposed end; the
  default is Tya, Dex and Ness in line with H arriving when all exposed values pop. The
  lineup counts as **one staged DATA group**, not extra character slots. At thumbnail the
  height differences, row depth and posture must remain legible. Anonymous avatars,
  generic children or adults, grey coverall figures, mannequins, duplicates and invented
  characters are forbidden. This is how monotonic stacks, next-greater problems, and
  comparison chains stage.
- **Target / goal** → a picture frame, wall-safe dial, or scale that _balances_ when met.
- **Earlier answers** (a DP table, memo, or rolled `prev`/`curr` state) are DATA — a worn notebook with earlier
  pages pinned open (marks only — numerals or tallies, never writing), a grid of jars,
  pinned sub-answers on a cord — staged within the DP-direction performer's reach. It is
  never a technique cue on its own; the chosen body proportion is. Top-down with a nested gear train: the jars
  stand on the machine's housing ledge, one per gear level (one per level even when the
  train forks), the big head's finger on the full jar of the level being asked
  (`memo-jars-on-the-works`, §5). Bottom-up always uses the lower-body-dominant silhouette,
  including rolled-state rooms where the clipboard and discarded pages replace the retained
  table. A shelf of one jar per bin with climbing fills and no DP-direction performer
  in frame is the stored prefix array (`prefix-vessel-row`, §3.3), not a memo table.
- **Modifier staging** (§3.3): frequency as **piles** of repeated goods (taller pile =
  more); partition as a **real divider** between meaningful groups; running totals as an
  **accumulation vessel** (measuring cup, graduated tank, receipt — never a basket, §3.3)
  visibly holding everything gathered so far — one at each end of the run for two passes
  from opposite ends, a row of one jar per bin for a stored prefix array (§3.3 vessel
  family); duplicates as **two unmistakably identical objects** among distinct ones;
  sorting as a **naturally ordered collection**; visited as lids open behind the performer
  or photos turned to the board (§3.3).
- **Strings** → letter tiles on the rail; word ends are blank, slightly lower spacer tiles
  Buffer steps over (`spacer-blanks`); a character-indexed count is a flat type case of
  fixed compartments on the bench (`string-type-case`). Any letter-dependent idea must ALSO
  read script-free: duplicates are visually identical tiles (same color and chip), a matched
  path is a lit/flipped trail, shared prefixes are shared drawers. Letters are flavor;
  the idea must survive swapping them for abstract symbols (§13 script test).
- **Visited / seen** → footprints, opened doors, reached lamps, hooks with tags hung, tiles
  flipped over, bin lids flipped up behind the performer, photos turned face-to-the-board —
  never chalk (§3.3).
- **Emptiness law.** None / a missing value is the slot's own bare shape, lit and textured
  like its neighbours — an empty bin (lid open, nothing taken, no hand near it), a bare
  hook, a chain's last clip hanging open, a landing whose rail ends in a cap, a drawer
  opening onto bare wood, the stack's bare trivet or table-top — never static (Mr. Null),
  never dark / roped / folded (the rejected flight), never boarded (trap door), never a
  glow change (`cross-empty-slot`, §5 implementation props). No sentinel object stands at
  a run's end. A known empty **array cell** may have one small black-hole-like recess
  in its floor as §9 scene texture; the cell's open rim, empty interior, and place in
  the array must still be visible. Never darken the whole cell or use this for an
  unknown, null, rejected, or merely absent value.
- **Values as structure state** (§5 implementation props): a list value is its link's SIZE
  (a sorted list is a chain graded down its length); a tree node's value sits in a
  chest-height niche on its landing (≤4 pebbles or one numeral tile); a stored grid cell is
  a palm-sized chip in the floor's own checker pattern; a tuple is two unlike objects
  lashed with one short slack cord; a set, map or counter reads from the tag alone, a
  pouch beneath the tag, or identical tags stacked on one hook.

Numerals and letter tiles are the only text a room may _rely_ on — and after the script
rule above, only the numerals truly carry weight.

**Deliberately not encoded.** The code's _text_, edge-case lists, constraints, and **space**
complexity are **not** drawn (the code's _shape_ is furniture — §5 implementation props;
its text never is) — they are not spatial, they fail the mute test the moment you
try, and every attempt spends salient elements the oddity needs. They ride in the spec and
in the recall probe (§15). _Time_ complexity is the one exception: the whole room's
graded danger is a spatial and bodily experience (§7a), never a graph or stair picture.

---

## 7. Difficulty — the rug's border stripes

Every room has one neutral rug or floor mat. Its **countable border stripes alone** encode
catalog difficulty: Easy = 1, Medium = 2, Hard = 3. The base material is undyed wool,
stone, or another quiet neutral. It never uses green, amber, or red as a difficulty code;
those colors belong to the runtime environment (§7a). Keep one complete stripe band
visible at the published crop size. The rug is secondary and off the recall path.
Catalog difficulty and time complexity are independent: an Easy problem may take
quadratic time, and a Hard one may have a linear solution. Never let the rug's stripes
predict the room's danger.

## 7a. Runtime danger — the whole room

The **reference solution's verified time-complexity bound** determines how dangerous the
walkable interior feels. This is an environmental state, not a second prop, stairway,
tree, chart, framed picture, or literal damage to the algorithm's data. Use exactly one
class from the catalog's verified reference solution; do not infer complexity from the
problem title, difficulty, mood, or elapsed waiting. Bigger input makes the pictured
hazard harder to escape in the mnemonic, without claiming a numeric runtime estimate.

**Exact bound first.** Use worst-case time by default. If the reference instead guarantees
only an expected or amortized bound, record that qualification and its assumptions in
the spec notes and recall explanation; never relabel it worst-case. Name every size
variable and distinguish one operation from a whole sequence, preprocessing and output
construction. Ordinary hash-table lookup is expected constant time under its hashing
assumptions, not unconditional worst-case constant time. The picture teaches the
recorded growth family; the revealed explanation retains the exact bound.

**Family mapping.** `O(V+E)` is linear in the total vertices plus edges visited, and
`O(rows × cols)` is linear in total grid cells; neither becomes quadratic merely because
it has two symbols. `O(n log k)` retains both n and k, with the green route and golden
cross-gusts for its linear-times-logarithmic work. Independent nested input ranges
`O(a × c)` may use the repeated-effort orange family, explicitly retaining a and c;
that does not assert `O(n²)` without a stated common-scale definition. An exponential
search keeps its base, depth, branch limit and output factor in the explanation, e.g.
`O(n × 2ⁿ)` for materializing all subsets. A near-linear inverse-Ackermann bound retains
`α(n)` and its amortized qualification. An unlisted growth class requires a reviewed
family assignment with its exact bound preserved; never silently round `O(n³)` to
`O(n²)`, drop an output factor, or replace expected time with worst-case time.

| Runtime | Stable environmental signature | Bodily pressure |
| --- | --- | --- |
| `O(1)` | Clear, still, open air; stable neutral surfaces and unobstructed floor | Effortless safety |
| `O(log n)` | A few cool drafts and a small patch of moving dust near one opening | Mild, brief disturbance |
| `O(n)` | Broad green moss and foliage make the room visibly green; living growth traces one continuous route through it, with leaves drifting near the floor; the anchor and data stay clear | Manageable pressure, one traversal |
| `O(n log n)` | The green route remains, with repeated golden cross-gusts and leaf eddies at intervals | More work than linear, still navigable |
| `O(n²)` | Orange heat shimmer and scattered embers across a wide floor area; several safe steps remain | Oppressive, repeated effort |
| `O(2ⁿ)` | Red firelight and rapidly multiplying flame fronts at separate room edges, with smoke closing the visible exits | Severe spread, urgent retreat |
| `O(n!)` | A volcano visible through an existing opening; ash and a lava glow press toward the room, with the nearest threshold visibly threatened | Maximum danger, scarcely traversable |

**Binding:** The interior remains human-scale and physically enterable. One existing
architectural opening may show a volcano; never add a second landscape frame. Lava and
fire do not touch the cast or erase data, and they never become the oddity or the key
light. The primary source obeys §3b; environment hue is ambient material/light spill.
The hazard must read from physical shape, particles, and distance in grayscale, not
only from green/yellow/orange/red. It stays behind the anchor, coherent with the
setting and subordinate to the one action. Its severity is unrelated to the emotional
register, the catalog difficulty stripes, and the trap door. In new rooms, no painted
stairs, branching tree, complexity glyph, graph, or explanatory wall art may encode time.
The environmental runtime palette overrides §9's ordinary warm-neutral room-surface
default; canonical costumes, data glyphs, and the neutral rug retain their own colors.

**Legacy plates:** Existing authored prompts with `[CLIMB]` remain historical source
material until individually revised and reviewed. A reviewed update to a legacy room
may retain or restore its small, unlit wall-mounted climb picture when that visual
contract is requested. Record the exception and verified time bound in the room spec;
use `[CLIMB]` instead of `[DANGER]` in that plate so time has one visual channel. New
rooms use `[DANGER]` and omit the framed climb. This is an asset migration, not an
instruction to silently change the published 381 rooms.

For a reviewed legacy `O(n)` climb picture, place two or three tiny painted minion
walkers at distinct heights on its single straight ascending flight when the room's
visual brief calls for them. They stay wholly inside the frame and point uphill. The
flight's shape remains the complexity cue; these painted walkers are not the
room-scale `minions` divide-and-conquer beacon (§3.2), do not enter the cast or density
ledger, and never appear on the room's floor. Other climb shapes keep their existing
asset contract unless separately reviewed.

## 8. The Oddity — the turn, made impossible

Exactly **one** problem-specific impossible detail per room, beyond the fixed
technique-bearing distortions already required by the grammar (DP body proportions,
long arms, minions or suspended structure furniture). Those sanctioned carriers do not
license a second problem-specific oddity. The oddity has two non-negotiable properties:

1. **It encodes the solution's turning point** — the invariant, the aha, "the moment the
   algorithm turns" — not the technique (the anchor already says that) and not random
   surrealism. State the turn in five words first; then build the image.
2. **It is entangled with the anchor's body or action** — something the anchor (owner, or
   the beacon's performer) is touching, causing, or reacting to. An anomaly parked on a far
   shelf is furniture; an anomaly the anchor is wrestling with is a memory.

Be boldly impossible, not gently: vivid interactive strangeness is what sticks. Mr. Null is
never the oddity — he is a standing marker with a fixed meaning; the oddity is this room's
alone. **The oddity is never a blocked opening** (bricked, boarded, barred, cobwebbed) —
those textures belong to the trap door, the barrier and Mr. Null's doorway. **For an
anchor whose working face is a state face** (§8a state beacons) the oddity is an EVENT a
witness can react to, never architecture alone — the grooves must still be cutting, the
flight still folding, the shadow still crawling — and a `witness:` is cast whenever
density allows (§8a rule 3). A modifier's own cue (the twin, the divider, the vessel) is
never the oddity.

- Rotated array → the bin run wraps past the wall corner mid-sequence, `7` followed by `0`
  around the bend — under the very hand testing the midpoint (`too-hot-too-cold`).
- Duplicate hit → the twin tile already inside the window slides itself to the frame's left
  edge and pushes the edge out — the window shrinking from its own contents.
- Sliding-window shrink → the tag the window's performer hangs lands on an occupied hook,
  and the hook itself shoves the window frame forward.
- Bottom-up composed answer → the jar the lower-body-dominant `big-head` human places
  in the current bin contains the two earlier bins' jars poured together, two colors not
  yet mixed. A memo hit instead reads an already-filled saved jar without recomputing it.
- Failed branch → the footprints the sad returner walks back along are fading out behind
  them as they pass, the branch un-happening under their boots.
- Monotonic pop → every shorter figure stepping aside casts a shadow that falls toward the
  taller arrival, against the light.
- Impossible build → the bike parts strung in a closed loop stay on the floor while
  Gigabyte's ripple passes under them.

---

## 8a. The Emotional Score — faces, state & tone

Emotion rides on characters already counted in the density budget, so it is never left
blank — and every face has a job. Three jobs, never confused:

- **Working faces are technique redundancy** — the beacon's (or owner's) recipe, a second
  certificate of the anchor's verb for the glance test, constant across every room that
  beacon appears in.
- **State faces are algorithm events** — success, failure, comparison, invalidity,
  yielding, remembering, waiting, taking-the-best-now, keeping-only-the-top,
  cut-before-entering, been-here-before. They belong to the ACTION, are carried by whoever
  performs that event (the laughing minion, the sad returner, the yielding canonical
  lineup members),
  and **never collide with the reaction face**: a support carrier wearing a state face
  never also takes the reaction, and a state beacon's performer never takes a second face.
  **State beacons** — beacons whose working face is a row of the state vocabulary below, so
  the face _is_ the inference — are exactly: `big-head`, `rolled-sheet`, `greedy-grab`,
  `shelf-rank`, `sad-return`, `minion-basket`, `barrier`, `looping-footprints`,
  `two-walkers`, `shortest-rope`, `too-hot-too-cold`, `split-staircase`, `taller-arrival`,
  `shuffled-deck`, and the `null-doorway` performer. Every other beacon's working face
  (`minions`, `gear-nest`, `family-table`, `re-link`, `booking-board`, `tile-march`,
  `lamp-carrier`, `sliding-window`, `long-arms`, `chalk-pair`, `byte-switches`,
  `magnifying-glass`, `open-machine`) yields to the performer's reaction under rule 1.
- **Per-room emotional memory lives only in the reaction × oddity binding** — one face,
  aimed at this room's unique impossibility.

A §1.8 event effect may change a participant's visible state only when the worked trace
supports it. Give that participant one state face/body recipe; the effect does not
authorize a second reaction face aimed at the oddity. Do not add helped or harmed
people merely to contrast expressions. One room-wide tone keeps the anchor focal;
count any necessary participant as cast and an element under §1.6.

_(Numbered 8a so every existing § reference stays stable.)_

### Faces

- **No neutral faces, ever.** Every visible character holds exactly **one** legible
  emotion, carried by the whole body — posture, hands, shoulders, ears, tails amplify
  the SAME state, never a second one. Expressions must survive profile view (§9).
  Mr. Null is the one sanctioned blank: he has no face to hold.
  The §3.7 photograph is a static earlier moment, never a second live reaction; inference
  participants keep one context-supported working/state face. The carrier dog's body
  lean toward the matched answer supplies its eager focus; ears alone never do.
- **Expression scale.** At the published room thumbnail, the reacting character's head
  direction and whole-body lean must still point to the oddity; at normal room size,
  the brow, lids, and mouth must show the assigned recipe. If the face collapses into a
  generic smile or becomes too small at normal size, move the camera or character closer.
  Do not add a duplicate face, emotion icon, caption, or an oversized head unless the
  fired beacon itself requires that proportion.
- **Recipes are stills, and nothing smaller than a head-tilt carries a reading alone.**
  No darting, flicking, or shifting eyes — name the single place the eyes are. Squints are
  whole-face (one eye narrowed to a slit, the cheek pushed up); brow states are bilateral
  (never one brow); every recipe must survive profile view and ~200 px.
- **The anchor wears the working face of its owner or beacon** (§3.1, §3.2 recipe
  column) — the emotion OF the technique, whoever performs it.
- **Exactly one Reaction Face per room, by default** — the oddity's witness, aimed: gaze
  line and body vector pointed at the oddity, so the face is undescribable without naming
  what it reacts to (this is what makes it per-room memory, not a stock expression). Two
  reactions read as chaos.
- **Who takes the reaction** — in order:
  1. **Direct contact** — the oddity is in or against the anchor's hands or body (a hand
     stopped flat against the bricks, a tag shoving a frame, a deck reshuffling in the
     grip): the anchor's performer or owner takes the reaction — the performer's own
     reaction recipe (§8a(c)), the owner's fixed one (§8a(b)) — and that reaction
     recipe **replaces** the working recipe on that body: still one face, written in the
     OWNER or BEACON block (§12). The beacon's props and body shape (the big head, the
     long arms, the window frame) keep the technique legible while the face reacts.
     **Exception — state faces are never replaced.** A §8a state beacon (the list above)
     keeps its working face on direct contact, because that face _is_ the inference; the
     reaction then falls to rule 2 or 3.
  2. **A cast witness** — otherwise (the anchor _causes_ or merely _sees_ the oddity, or
     keeps a state face) the reaction goes to a support human, or to a beacon-free human
     cast purely to witness (`witness:`, §3.4 rule 6); the anchor keeps its working/state
     face. Support carriers of state faces (minions, returners, canonical lineup members)
     never
     witness.
  3. **Exemptions — legal only at cap; zero reaction faces, named in the spec notes with
     the §1.6 element count.** An ambient or state-forward exemption may be declared only
     when adding a beacon-free witness would push the count past 7 (8 under the §4
     overflow); under cap the witness is mandatory, gaze and body aimed at the oddity. The
     **ambient exemption** — the oddity is scene-borne (lighting, architecture) rather
     than an event — the anchor's gaze acknowledging the ambience counts as the witness
     (an acknowledging gaze is not a reaction face — Buffer's serene gaze may do it without
     breaking his witness ban, §3.5). The **state-forward exemption** — every character in
     frame carries an owner face or a state face the inference needs; the state faces are
     then the room's emotional memory. For a state-beacon anchor the oddity must be an
     event the witness can react to, never architecture alone (§8 rule 2).
- **Emotion-bleed guard.** Image models homogenize expressions across a cast. Whenever a
  reaction face **or more than one distinct state face** is present, the render prompt
  MUST carry the contrast line, naming every other character's mouth state explicitly:
  _"Only <X> reacts (<X's mouth state, e.g. O-mouth>); <each other character by name>:
  <mouth state, eye state in ≤6 words>"_ — e.g. "Buffer: eyes half-closed, tiny smile;
  Badger: jaw set, mouth closed". When canonical people-as-data are present, add: _"the
  lineup members keep their canonical identities and hold only their posture state."_
  When minions are present, add: _"only the returning
  minion laughs; the working minion's face is hidden (head down, back to camera); the main
  human's lips are parted, not laughing."_
- **Prompt with recipes, never nouns.** Emotion nouns ("pride", "glee") collapse into
  one generic grin at chibi scale. §12 face directions use the mechanical recipe —
  brow, lids, mouth, head, weight, hands — never the label alone.
- **Whole-body cause and effect.** Name one visible cause, the gaze target, mouth and
  brow state, shoulder line, hand contact, and weight shift in the render prompt.
  A happy outcome opens the chest and releases the hands; a sad loss drops the
  shoulders and gaze; worry braces the stance; surprise recoils toward the cause.
  These are recipes for the existing character, not permission for an extra actor or
  second event. The 26 inference cues keep their own state recipes and evidence.
- **Cross-cultural floor.** Only the broad-read basics are assumed legible everywhere:
  joy, surprise, worry, frustration, sadness, calm focus. Any richer state (suspicion,
  wonder, satisfaction, sheepishness) must be **context-supported**: posture plus prop must
  carry the state even if the face misreads. Animal signals never carry a reading
  alone — a tail or ear cue must be paired with a universal body cue. **Banned
  gestures:** thumbs-up, OK ring, V sign, beckoning, winks, tongue-out, and
  index-finger pointing at people.
- **Buffer never serves as the room's reaction witness** — his non-reaction is a running
  gag, usable only alongside another character's true reaction (see Longest Substring,
  §11). Like his slow-pointer ban in §3.5, this keeps his one meaning intact. **Mr. Null
  never reacts and is never the witness.**

#### The state-emotion vocabulary — algorithm events as bodies

These recipes encode what the algorithm is _doing_ at the frozen instant. They belong to
the ACTION, so they never compete with the one reaction face. Every performer of a beacon
whose meaning is an event wears the matching state recipe; canonical people-as-data wear
the posture half only. Each row is mechanical (brow / lids / mouth / head / weight / hands), and the
last column names the one thing that keeps it apart from its nearest neighbour at chibi
scale.

| Algorithm event              | Code event it stands for                                       | State face & body (recipe)                                                                                                                                                                                                                                                         | Carried by                                                                                                                     | Distinct from its neighbour                                                             |
| ---------------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| **Success / value returned** | A subproblem returns; the target is found; the check passes    | Laughing: brows up, eyes crescent, mouth open wide, corners up, chin up, arms up or basket held out in both hands at arm's length, stride long, weight forward on the front foot                                                                                                   | `minion-basket`; the finder at the end of any search when the target is in hand                                                | mouth corners up, chin up — never the round O of shock                                  |
| **Failure / dead end**       | A recursive branch fails; undo the latest choice and backtrack | Empty-handed: brows drawn in and up at the centre, lids heavy, mouth flat, head down, shoulders dropped, palms turned out, weight back on the heels, walking back over their own out-and-back footprints                                                                           | `sad-return`; any human backing out of a dead branch (Badger keeps his fixed determination — the dead end reads in the tunnel) | palms out, walking, head down — never a half-turn, never standing still                 |
| **Comparison — midpoint**    | Test `mid`; too high / too low                                 | "Too hot": head jerked back, brows up, mouth open, shoulders up · "too cold": leaning in, brows knotted, lips pursed, hand cupped toward it; the testing hand stays ON the midpoint; the other hand already pushing the discarded half away, weight shifting off the rejected side | `too-hot-too-cold`                                                                                                             | mouth open, hand still ON the midpoint — never the withdrawn hand of invalidity         |
| **Comparison — landing**     | Compare at the node; choose a subtree                          | Squint-and-choose: one eye narrowed to a slit with the cheek pushed up, chin tucked, head tilted from the landing's value to the chosen flight, facing down the well, one boot on the chosen flight, a flat palm toward the discarded flight                                       | `split-staircase`                                                                                                              | facing DOWN the well with a flight discarded — never the depth-scale body's upward gaze |
| **Comparison — appraisal**   | Pick the cheaper edge                                          | One knee down, one eye narrowed to a slit, cheek pushed up, head tilted toward the ropes, fingers pinching two lengths, lips pressed                                                                                                                                               | `shortest-rope` only                                                                                                           | kneeling on the floor between tables — never items held at chest height                 |
| **Comparison — two fronts**  | Pick the smaller head of two runs                              | Standing, two held items at chest height, eyes on the smaller of the two, lips pressed, brows level, the chosen hand already lowering                                                                                                                                              | the `minions` combiner at the merge instant; the `re-link` merge (spec notes "appraisal instant")                              | standing, items at chest height — never kneeling over ropes                             |
| **Invalidity**               | The validity check fails; skip this choice                     | Mr. Null's blank stare through the doorway; the human's invalidity recoil — brows up, lids wide, mouth pulled tight, head pulled back, the piece held back against the chest in the withdrawn hand, weight back and away from the doorway                                          | `null-doorway` (+ the performer at the candidate)                                                                              | mouth tight, hand withdrawn holding the piece — never mouth open on the midpoint        |
| **Yielding / popped**        | Pop while the top is smaller than the newcomer                 | Resigned step-aside: brows soft, lids down, mouth flat, shoulders down, hands at the sides palms in, standing, a half-turn away, weight on the outside foot; the arrival chest out, chin up                                                                                        | the shorter canonical lineup members of `taller-arrival`; any canonical person leaving a structure                            | hands at the sides, palms in, standing, half-turn away — never palms out, never walking |
| **Remembering / cache hit**  | The sub-answer is already known; reuse it                      | Calm "already know it": brows level and relaxed, lids half-lowered, small closed smile, head tilted toward the earlier answer, finger already resting on it                                                                                                                        | top-down `big-head`                                                                                                     | head tilt + finger on the answer — never Buffer's level serenity                        |
| **Building from solved states** | Bottom-up recurrence constructs the next result from completed earlier answers | Calm upward build: brows level, mouth closed, gaze on the next state, one foot planted at the base, one hand indicating a completed earlier answer and the other placing the next answer | bottom-up `big-head`, `rolled-sheet` | waist-down 3:1 silhouette and active next-state construction, never a memo lookup |
| **Waiting in order**         | Queue: first in, first served                                  | Patient line posture: brows level, lids relaxed, mouth closed, hands clasped low in front or hanging at the sides, weight even, facing the front of the line                                                                                                                       | queue-room canonical people-as-data; minions waiting their turn; unyielded lineup members                                      | standing square, facing the front — never a half-turn                                   |
| **Taking the best now**      | Greedy: take the locally best, never revisit                   | Decisive grab: brows high, open grin, chest out, weight on the front foot, one hand closed on the item, a GAP left in the row, eyes on the item not the row                                                                                                                        | `greedy-grab` only                                                                                                             | a horizontal row and a gap — never a shelf and a bin                                    |
| **Keeping only the top**     | Heap push/pop; `if len > k: pop`; pop the best in order        | Gatekeeper's appraisal: brows drawn down, chin tucked, lips pursed, eyes on the watched slot, one hand lifting the newcomer to its slot, the other nudging the loser over the shelf edge into the bin (or lifting the top trophy off onto the output row)                          | `shelf-rank` only                                                                                                              | a vertical shelf with a bin or output row — never a gap in a row                        |
| **Cut before entering**      | Bound fails; the branch is never visited                       | Lowering the bar while turning away: brows level, mouth closed and firm, gaze past the barrier to the next open branch, no footprints beyond the bar                                                                                                                               | `barrier`                                                                                                                      | the bar lowered before any footprint — never a walk back                                |
| **Been here before**         | Visited-set hit; fast meets slow                               | Stopped mid-stride, head down at the old print under the boot, brows up, mouth slightly open, weight caught on the back foot                                                                                                                                                       | `looping-footprints`; the slow walker of `two-walkers`                                                                         | stopped ON the ring — never walking out-and-back                                        |
| **Held breath (searching)**  | The instant before the find; the next candidate chosen         | Lids wide, mouth closed, head turned to the next candidate, weight on the toes, hands low                                                                                                                                                                                          | `lamp-carrier`; any searcher the instant before the find                                                                       | mouth closed, hands low — never the open-mouth recoil                                   |

#### (a) Per-beacon working faces — the score's index

The full recipes live in each beacon's §3.2 row; this table is the index the encoder reads
when scoring a room and the one line per beacon that §12 pastes. Owners keep their fixed
faces (b). Where a beacon's working face _is_ a state face (the sad return, the recoil, the
laugh), the state recipe is the working face — one recipe, not two. **The tell is always a
silhouette fact** (head angle, arm, hand, weight, prop) — never eyes or brows alone. The
working-face names below are the beacon's, not any human's: a §8a(c) signature recipe that
matches one is not a casting reason (§3.4 rule 3).

| Beacon                                            | Working face                                                        | The one tell the prompt must carry                                                                                      |
| ------------------------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| top-down `big-head` | Calm "already know it" (remembering) | finger already resting on the saved answer |
| bottom-up `big-head` / `rolled-sheet` | Calm upward build from solved states | foot at the base, gaze and hand on the next state; rolled sheet retains only live scalars |
| `greedy-grab`                                     | Decisive grab (taking the best now)                                 | one hand closed on the item, a gap left in the row                                                                      |
| `minions`                                         | Receiving combiner (the two-fronts comparison at the merge instant) | arms out at waist height, palms up — or two fronts held at chest height, the chosen hand lowering                       |
| `minion-basket`                                   | Laughing return (success)                                           | basket held out in both hands at arm's length, chin up                                                                  |
| `sad-return`                                      | Empty-handed return (failure)                                       | palms out, head down, walking back on the out-and-back prints                                                           |
| `barrier`                                         | Firm refusal (cut before entering)                                  | one hand lowering the bar, body already turning away                                                                    |
| `gear-nest`                                       | Hushed wonder (watcher only)                                        | hands still, head craned toward the smallest gear                                                                       |
| `family-table`                                    | Joining joy                                                         | one hand flat on each table, arms wide                                                                                  |
| `shortest-rope`                                   | Appraising (comparison)                                             | one knee down, fingers pinching two ropes, the dropped rope behind the heel                                             |
| `re-link`                                         | Live-link calm (the two-fronts comparison at the merge instant)     | steady hands on the live link under the chains                                                                          |
| `booking-board`                                   | Counting focus                                                      | finger on the divider + key (sweep) / thumbs fusing two slats (merge)                                                   |
| `tile-march`                                      | Metronome determination                                             | mid-stride, the flipped boundary at the trailing heel                                                                   |
| `looping-footprints`                              | Been here before                                                    | head down at the old print under the boot, stopped on the ring                                                          |
| `two-walkers`                                     | Fast walker's long stride; slow walker's been-here-before           | two stride lengths on one ring, the rear print about to land in the front walker's                                      |
| `lamp-carrier`                                    | Held-breath focus                                                   | lamp raised to shoulder height, head turned to the next-brightest doorway                                               |
| `sliding-window`                                  | Leading-edge focus                                                  | a hand on each upright, leaning the way it slides                                                                       |
| `two-windows`                                     | (furniture — no performer face)                                     | two one-tile frames on parallel rails, no hand on either                                                                |
| `long-arms`                                       | Stretched concentration                                             | a hand on each end, head turned to the hand about to move                                                               |
| `too-hot-too-cold`                                | Comparison recoil (midpoint)                                        | flinch back or lean in with the hand ON the midpoint, the other hand pushing the rejected half away                     |
| `split-staircase`                                 | Squint-and-choose (landing)                                         | one boot on the chosen flight, palm to the discarded one, facing down the well                                          |
| `taller-arrival`                                  | Arrival; the lineup yields                                          | chest out, chin up, mid-stride — versus the half-pace step-aside                                                        |
| `shelf-rank`                                      | Gatekeeper's appraisal (keeping only the top)                       | one hand lifting to the top slot, the other pushing the loser over the edge (or the top trophy off onto the output row) |
| `shuffled-deck`                                   | Blind draw                                                          | head turned fully away, card at arm's length overhead                                                                   |
| `chalk-pair`                                      | Transformation wonder                                               | arms lifted, chalk mid-air at the board                                                                                 |
| `byte-switches`                                   | Methodical                                                          | finger on one switch, arm along the row                                                                                 |
| `magnifying-glass`                                | Detail fascination                                                  | lens an inch from the detail, head craned over it                                                                       |
| `open-machine`                                    | Absorbed                                                            | wrists deep in the works, head tilted into the panel                                                                    |
| `null-doorway` (the human at the candidate)       | Recoil / refusal (invalidity)                                       | the piece held back against the chest, hand withdrawn, head pulled back                                                 |
| the depth-scale body (§5 Tree / Trie; owner-free) | Measuring stillness                                                 | full height on a landing (or at the drawer wall), palm on that landing's rail, chin lifted, gaze running up the well    |

#### (b) The owners' fixed faces

| Owner        | Working face (recipe)                                                                                                                                                                               | Reaction face (recipe)                                                                                                                                              |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **BADGER**   | Determination — brows down and in, lids narrowed, lower lip pushed out over a set jaw, head low, shoulders driving forward, weight on the front paw, pickaxe mid-swing, headlamp steady on the work | Startle — brows shot up, mouth open, recoil half-step, weight back, pickaxe hand frozen mid-swing, free paw thrown up; ears back (paired with the body cue)         |
| **GIGABYTE** | Hunger-joy — mouth wide open in a grin, eyes crescent-happy, belly forward, claws spread at the landing, rings spreading                                                                            | Straining frustration — braced claws, brows knotted, mouth clamped with the lips pulled back over the teeth, whole body straining at the thing his ring cannot pass |
| **BUFFER**   | Unbothered serenity — half-lidded, tiny smile, deliberate hands                                                                                                                                     | Static gag: eyes fully closed mid-blink while the hand keeps placing the tile perfectly straight — _still_ serene (gag only)                                        |
| **MR. NULL** | None — blank white missing-pixel eyes, no mouth, perfectly still                                                                                                                                    | None — never reacts                                                                                                                                                 |

#### (c) The free humans' repertoire — signature recipes for casting by emotion

Each human's 2–3 signature recipes: their home-range working faces (the states they carry
most legibly — used to _cast_, the beacon's recipe is what they then perform) and their
own reaction recipe (what they wear when they take the reaction — as the performer under
rule 1, or as the witness under rule 2). **Every reaction recipe names a body vector; the
spec completes it with the oddity ("toward the bricks").** The reaction family is the axis
the §5b neighbor contract checks. A signature recipe that equals a beacon's working face
is not a reason to cast that human for that beacon (§3.4 rule 3).

| Human     | Signature recipe 1                                                                                                                                                       | Signature recipe 2                                                                                                                            | Signature recipe 3                                                                                    | Reaction recipe                                                                                                                                                                             | Reaction family |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| **BEN**   | Delighted certainty — brows high and relaxed, wide open grin, chest out, weight rocked back                                                                              | Appetite — lids low, lips parted, eyes on the prize, hand already reaching                                                                    | —                                                                                                     | Wide-eyed surprise — brows shot up, round eyes, mouth open, head and chest snapped toward the cause, weight back, grip loosened, donut forgotten                                            | surprise        |
| **TYA**   | Bright focus — brows level, eyes locked on the work, small closed-mouth smile, leaning in                                                                                | Eager lean — up on the toes, hands on the work's edge, mouth open in a small breath                                                           | —                                                                                                     | Shock — O-mouth, round eyes, whole body twisted toward the cause                                                                                                                            | surprise        |
| **H**     | Appraising focus — one eye narrowed to a slit, cheek pushed up, slight chin tuck, head tilted toward the thing judged, down-gaze along his pointing finger (never blank) | Measuring stillness — full height against a structure, chin lifted, gaze running _up_ it, palm flat on the landing's rail, spine straight     | —                                                                                                     | Measured double-take — brows up, mouth closed, head and chest turned toward the cause, chin lifted, one hand paused mid-gesture, weight back on the heels                                   | appraisal       |
| **LEO**   | Quiet recognition — soft closed smile, relaxed lids, the work tilted toward him                                                                                          | Small dejection — head down, boots dragging, glasses slid to the nose tip                                                                     | Shy wonder — brows up, mouth slightly open, chin down, eyes up at the thing, hands clasped            | Caught thinking — brows up, mouth flattened, finger to chin, head and shoulders tipped toward the cause, weight rocked back                                                                 | appraisal       |
| **NESS**  | Investigative intent — brows drawn, head craned toward the clue (posture carries it)                                                                                     | Hunter's crouch — knees bent, head low, eyes cutting ahead, one hand flat on the floor or rail                                                | Empty-handed trudge — head down, shoulders dropped, palms out, curls forward over the face            | Doubting lean — chin tucked, head turned toward the cause, one eye narrowed to a slit with the cheek pushed up, mouth pulled to one side, weight back on the far hip, free hand half-raised | appraisal       |
| **LINK**  | Satisfied calm over finished work — closed-mouth smile, steady hands, unhurried shoulders                                                                                | Careful hands — brows knit, lips pressed, head close to the work, hands slow and steady                                                       | Relief — brows up, eyes closed a beat, mouth open in an exhale, shoulders dropped, hands off the work | Wince — shoulders up, teeth showing, head turned to the cause, flinching lean-back                                                                                                          | defensive       |
| **BRUNO** | Warm joy — closed-mouth smile, chin up, arms wide                                                                                                                        | Steady strength — feet wide, elbows out, chin level, slow breath, hands flat on the work                                                      | —                                                                                                     | Protective frown — brows down, mouth pressed tight, stance widened, weight dropped, chest turned to the cause                                                                               | defensive       |
| **DEX**   | Eureka wonder — eyes and mouth round, arms lifted, hands open                                                                                                            | Sly mischief — crooked grin, chin down, eyes up, one hand behind the back (context: the trick object in frame — a palmed card, a swapped jar) | —                                                                                                     | Sheepish oops — shoulders to ears, half-smile, eyes down at the mess (context: the mess is in frame)                                                                                        | sheepish        |
| **QUEST** | Scholarly fascination — leaning in past comfort, glasses slid down, lids wide, mouth slightly open                                                                       | Weary trudge — goggles pushed up, pack straps sagging, palms out, boots heavy                                                                 | —                                                                                                     | Flustered scramble — knees bent, arms juggling, mouth open, eyes and goggles turned to the cause, weight forward                                                                            | surprise        |

### Tone — the register of the scene

Every room is scored in exactly **one** of five registers, at a stated **intensity**
(subtle / medium / theatrical). Tone is expressed through — in priority order —
**key-light temperature and light-shape** (even wash / single pool / shaft) and **air**
(dust motes, steam, stillness); **window weather** is an optional reinforcer only where a
window exists. Tone never changes costumes, canonical surface identities, rug stripes, or the
runtime danger class (§7a).

| Register           | Default intensity | Feels like                                                                               | Typical algorithms                                                                        |
| ------------------ | ----------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| **Steady craft**   | subtle            | warm even wash, sleeves rolled, unhurried competence                                     | sorting, two pointers, prefix sums, list surgery, window sweeps, table-filling DP         |
| **Quiet suspense** | subtle→medium     | held breath, long shadows, one pool of lamplight                                         | search, backtracking mid-hunt, detection before the find, the sweep before the count      |
| **Warm triumph**   | medium            | golden hour, dust motes, lifted chins                                                    | greedy picks, final merges, answer reveals, minions coming home with baskets              |
| **Comic chaos**    | theatrical        | mid-crash energy, ONE startled witness, the rest heads-down mid-work, something toppling | overflow traps, monotonic-stack step-asides, worst-case demos, a ripple stopped by a loop |
| **Hushed wonder**  | theatrical, slow  | cool dimness where the glowing focus IS the room's single primary source, wide eyes      | recursion reveals, divide & conquer, oddity-forward rooms                                 |

Binding rules:

1. **Suitability:** the register must match what the algorithm's _turn_ feels like to
   run — never picked for variety alone.
2. **Contrast:** course-neighbor rooms must differ in register where suitability
   allows; where neighbors legitimately share a register (technique-clustered
   courses), they MUST differ in **intensity or light-shape** — the second axis exists
   precisely because suitability clusters.
3. **Theatrical binding:** arousal narrows attention, so in comic chaos and hushed
   wonder the most arousing element must BE the anchor's action + oddity as one unit —
   never a separate spectacle elsewhere in frame.
4. **Rug protection:** the neutral rug has one complete stripe band visible under
   the register's key light; difficulty depends on the stripe count alone.
5. **The floor is "distinct".** Subtle is a register, not an excuse — "neutral
   documentary" is banned.

## 8b. The Trap Door — the wrong turn, optional

Rooms encode the solution; interviews are lost to the _seductive wrong approach_. When a
problem has one canonical trap — the brute force everyone reaches for, the structure that
looks right and isn't — it may be encoded as **the door you didn't take**: a second door,
with a cobwebbed, boarded leaf held a hand's width ajar, the same size as the one you came
through, set in the **flanking wall immediately beside the entry** — half-caught at the
frame's near edge, where the doorway camera (§9) can just include it. Tiny Destiny, the
trap devil, waits in the dark behind that leaf and peeks around its near edge. The leaf
occludes his body; he never stands in front of it. (Never the entry wall itself: that is
the one wall the camera can never show.)

Rules, because this is the easiest thing in the grammar to overuse:

- **Optional and rare.** Only where the trap is canonical for that problem — never as
  decoration, never more than one, never invented to fill the frame.
- **It costs one salient element** against the §1.6 budget of seven, including Destiny and
  the small physical clue within the recess. If the clue becomes a second focal group,
  simplify it or omit the door.
- **At the viewer's shoulder.** Beside the entry means it is discovered on the way _out_,
  never on the door → anchor → data → oddity path (§2) — the one sanctioned exception to
  §9's "nothing critical near the crop edge", because peripheral is the point. It must not
  compete with the oddity: the boarded leaf, Destiny, and recessed clue are small and
  lower contrast; the oddity moves. Keep the anchor, data, target, and full example input
  unobscured.
- **The wrong turn must be inferable.** Stage a small physical action or consequence in
  the space behind the leaf that lets a learner deduce the tempting approach named by
  `trap:`. A repeated task may recede into a short side passage to convey its cost. Use
  the problem's actual prop language; no equation, caption, arrow, abstract diagram, or
  label explains it. Example numerals may appear on physical tags when needed. The
  `trap:` sentence remains the probe answer, not text in the image. Destiny lures the eye
  toward that route but never performs the main solution.
- **Depth stays peripheral.** A modestly wider camera can reveal the recess, which must
  occupy no more than about a quarter of the frame. Keep it dimmer than the main work;
  faint practical light may reveal the physical clue but may not turn the trap into the
  focal point.
- **Destiny has one fixed look.** Use his canonical sheet: a tiny russet chibi devil with
  tousled auburn hair, two short charcoal horns, pointed ears, amber eyes, one small fang,
  a ragged charcoal vest and trousers, worn boots, and a thin arrow-tipped tail. Show at
  most his face, one shoulder, and one hand in the door crack; the interior stays dark and
  his eyes reflect room light without glowing. He belongs to this channel, owns no
  algorithm, and is neither a free-cast performer nor a witness. If a trap door is drawn,
  Destiny must be recognizable there at the published size; a plain red-haired child
  without the horns and pointed ear is not Destiny. Omit the optional door if his identity
  cannot remain legible without stealing focus.
- **Not Mr. Null's door.** The trap door is boarded and contains Destiny; Mr. Null stands in
  an _open_ doorway on a row, column, or diagonal line (§3.1). The two never share a wall.
- **No baked character badge.** Room plates contain the in-scene characters only. Character
  avatars and name labels belong to the app UI; never paint them into the room image.

---

## 9. Composition & Readability

- **Camera:** eye level, from the doorway, slight wide angle; **deep focus — everything
  from the near rug to the far wall sharp, no bokeh; no element that carries meaning may
  be soft** (Mr. Null's far doorway, the deep depth station, the lower flights). The whole
  room fits the 16:9 plate; nothing critical near the crop edge (published plates render 1376×768).
- **Depth law (every creation and update):** show a traversable floor route through
  foreground, middle ground, and a distinct far plane. Receding walls, shelves, or
  structure must establish believable perspective and human scale; openings need
  visible thickness and a destination. A flat backdrop, painted perspective, bokeh,
  or the optional trap recess alone does not satisfy room depth. Keep the anchor and
  full staged input clear along the route.
- **Texture of the scene without disturbing it:** give each new or revised room at
  least **five distinct, small** lived-in details. They may affect the ground, walls,
  furniture, props, or people: a floor or plaster crack, chipped or broken wood,
  a short rug tear, a dented asset, a slight tilt, a tiny food or insect detail,
  or a small injury such as a bandaged leg or hand, a forehead scrape, or cracked
  glasses. A known empty array cell may have a small recessed black hole (§6), and
  an artist's small picture may be painted on or hung on an interior wall. Vary
  surfaces or materials rather than repeating the same mark five times. Place at
  least one detail beside an existing important value, position, offset, boundary,
  or action so that spot is easier to find again. A wall picture can echo the existing
  problem action without labels, extra data, or a second algorithm/runtime diagram;
  the room and the full plate remain miniature-diorama 3D, never a painted illustration.
  Texture may reinforce an existing state but never changes the example or supplies
  a missing proof. Keep every texture detail below the anchor in salience; never cover
  digits, working hands, facial state, canonical costume, difficulty stripes, runtime
  cue, trap clue, or the walkable route. An injury may not change the algorithm's
  working pose or emotion; cracked glasses must leave the eyes, gaze, and identity
  legible. Make at least one mark bold enough to read at normal room-preview size:
  a visible split, chipped edge, or frayed cut rather than a vanishing hairline.
  Its shape can feel forceful or surprising without becoming another focal action.
  Prefer marks on existing surfaces and characters when the room is dense. An added
  person or animal must obey cast, face, and density rules; any conspicuous object
  counts toward the element budget. If five details crowd or confuse the scene,
  restage them as small surface or costume marks rather than silently dropping any.
- **Freeze rule:** the single ACTION must carry visible evidence of its past _and_ its
  future in-frame — inner rings already passed and outer rings untouched; an abandoned
  tunnel with its chalk X behind and a dark branch ahead; earlier notebook pages pinned
  open feeding the current one; the sad returner's footprints going out and their body
  coming back. A viewer who has never met the cast should be able to say what happens
  next.
- **Blocking:** anchor at the natural focal point, mid-action. Support characters
  smaller, _feeding or reacting to_ the anchor's action — never idle mascots. Multi-phase
  solutions use depth stations (§2). A §3.7 participant must visibly supply the specified
  relationship within this same action, never a separate vignette. A witness stands
  one to two paces inside the room on
  a side wall at the plate's near edge, or mid-depth beside the data — never "at the
  door" (the entry wall is behind the camera); no character is placed on the entry wall.
  Mr. Null stands still, framed in his doorway, off the focal point, on one straight floor
  line of drained tiles from the candidate that runs _away_ from the camera (§3.1).
- **Direction-neutral by default:** no meaning may depend on left-to-right scanning.
  Order reads as depth (door → light source), monotonic ramps, or physical hand-offs — a
  mirrored render must still be correct (§13 mirror test). The sole binding screen-space
  exception is the Sorting collection's height-lineup: shortest at right, rising left.
- **Faces:** characters may face their work, not the camera — a candid still, not a
  lineup. Every face still acts: working, state, and reaction faces and the room's tone
  come from the emotional score (§8a). Every beacon's working recipe must survive
  **profile view** — the recoil, the squint, the laugh, the drooped shoulders read from
  the side.
- **People as data:** use **2–3 distinct canonical humans** chosen from Tya, Dex, Ness and
  H, each with exact face, hair, costume, accessories and palette from the supplied
  character sheet, in one straight row receding toward the light (§6). Each holds only
  the posture state of the role (§8a); identity and costume carry no algorithm meaning.
  A lineup must be nameable as "canonical people in a row by height" at thumbnail, with
  every identity still recognizable. A `taller-arrival` may add one different canonical
  human at the exposed end. Anonymous avatars, generic children or adults, grey coverall
  figures, mannequins, duplicate identities and invented characters are forbidden.
  **Minions** must be visibly _smaller copies_ of the main human — same costume colours,
  same hair, same beard or glasses, shrunk uniformly with the head-top at the main human's
  waist, canon head-to-body proportion (never a big head, long arms, or any body beacon),
  on the floor, never overlapping the main human's silhouette, at most 3, one generation,
  only one showing its face — never a second cast member.
- **Prop scale-up rule:** small-prop beacons render their prop at storybook exaggeration — the
  deck as big as a loaf of bread, fanned in an arc so every back shows; the switches
  hand-sized levers on a board as wide as the performer's arm span; the magnifying glass
  dinner-plate sized; the clipboard sheet as large as the performer's torso; the chalk-pair
  objects and arrow spanning a table top — and P-class props are held above the shoulder
  line (§3.2 thumbnail classes).
- **Light:** one believable primary source — the door-side wash by default (§3b); a deep
  lamp pool or focal glow only under the §3b deep-source exception (quiet suspense /
  hushed wonder) — placed to lead the eye door → anchor; its temperature and mood are set
  by the tone (§8a).
- **Palette:** the room's _surfaces and materials_ stay warm-neutral so costume colors
  and the room environment carry meaning; the _key light's_ temperature and grading are set by the
  tone register (§8a). The neutral rug keeps its stripes legible under any light. Costumes are canon — never restyle a character; the chosen
  DP-direction body or long arms changes proportions, never the costume, and **only the performer** carries
  the changed proportion — every other figure keeps canonical chibi proportions (the
  prompt's contrast line, §12). `aged-wait` alone adds the §3.7 age cues to its named
  human while retaining that identity, costume, height and beacon proportions; its
  younger photograph is static evidence, not a live duplicate. **Mr. Null is the one gray-static body in a warm room, and
  nothing else may be static-textured** — no tile, screen, or oddity borrows his texture;
  Gigabyte's belly glow is a canon surface, not static, and never lights the room.
- **Style:** every plate renders in **Handcrafted 1:12 miniature diorama stop-motion** (the §12 [STYLE] block
  is mandatory and verbatim) — never flat illustration, anime, photoreal, or watercolor.
- **Thumbnail:** the room must survive being shown at card size in product. At ~200px the
  anchor's stated thumbnail tell (§3.2 classes — a head three times its pencil-thin body,
  long arms, a window frame, a split staircase, a lineup; a P-class prop
  above the shoulder line; a D-class setting) and the setting must still be nameable; if
  only the rug survives, the composition is too busy (§13 thumbnail test).

**Motion variants.** When a room is animated (the video pipeline), the still is the law and
motion may only _replay_ it: the camera never leaves the doorway, there are no cuts, and
only the one ACTION loops. The oddity moves **last and once** — a single beat after the
action, so the eye lands on it in the same order as the still's read path. Light stays
constant. Mr. Null never moves.

**Additional stills.** An extra plate for an existing problem keeps the room's frozen
address and the same reference solution. Its owner or beacon, cast, structure,
invariant-carrying data positions, oddity meaning, difficulty stripes, runtime danger, light law,
and optional inference and trap remain binding. Move the eye-level camera sideways
within the doorway and freeze a different instant of the one action; a data position may
change only as the visible consequence of that action. The new silhouette,
depth staging, and visible changed state must make the plate distinguishable beside the
original at thumbnail size. A reference image is a canon guide, not a composition to
trace. The anchor must still touch its named data detail; a background cue cannot become
the focus or a second action. Count every new foreground prop against the density budget.
An extra still fails if it introduces a numeral, letter, object, person, or gesture with
unassigned algorithm meaning, even when the rest of the plate looks correct. Preserve
the original plate and publish the new plate only after a visual and semantic review.
When a v2.4 variant expands its staged inputs to six, it records the original and
extended examples, proves the intended answer and absence of false answers, and
keeps the original values in their algorithmically meaningful positions.

---

## 10. The Encoder — problem → room spec

**Encoder inputs** (provided, never inferred): the catalog slug, catalog difficulty, the
course's **designated reference solution**, its exact time bound and any expected/amortized
qualification and assumptions, and its small
example. Alternative solutions are out of scope — no owner or beacon may appear for a
technique the reference solution does not use; if a sibling problem should showcase the
alternative, that is a course-level choice recorded in its own spec.
An inference cue additionally requires the reference operation or trace that supports its
consequence. In particular, an age gap cannot supply a missing complexity or benchmark.

Twelve steps:

1. **List techniques** actually used by the reference solution (not the problem's tag),
   and the helper steps (§3.3 modifiers).
2. **Fire the owner & beacon rules** (§3.1–3.2): mark every MUST-appear owner and every
   beacon that fires, with its id (two-pointer selector, §3.2). Note Mr. Null if a
   positional constraint check rejects candidates.
3. **Pick the anchor** by §4 (design course → the open machine, §4.4; zero rules → the
   magnifying glass, §4.3). Displaced must-appears become support — never cut.
4. **Cast the humans** (§3.4): for each performed beacon choose a performer by variety
   (the hallway neighbors' `cast:` and the beacon → performer history — spread law),
   physical fit, and emotion; add a beacon-free `witness:` whenever the reaction needs one
   and density allows (mandatory under cap, §8a rule 3). Record `cast:`. Place Mr. Null
   only if an invalid choice is part of the idea (`null_marker:`).
5. **Choose the setting**: the invariant-carrying structure's room (§5) — unless a
   mandated analogy (§5a) claims the technique, which wins; nest delivery structures as
   furniture; apply the locus rule.
6. **Stage the data** (§6): one group, countable where possible — objects, or people when
   values are compared; stage the modifiers on it. Select at most one §3.7 inference cue
   if the reference operation justifies it; record the observation, one/two-step inference,
   participants and extra elements, then check its guard against every fired cue. A
   missing relationship stays absent rather than being invented from the problem's tag.
7. **Find the oddity** (§8): five-word turn → one impossible, anchor-entangled detail.
8. **Stage supported event effects** (§1.8): for each depicted event, record its trace
   evidence and visible resulting state when one exists. Use `event_effects: []` when
   none adds useful evidence. Never invent an opposite outcome or extra person. Mark a
   wrong or omitted-move effect as a counterfactual and keep it visibly separate from
   the correct reference path. Preserve the target, full input, index base, answer, and
   density ledger.
9. **Score it** (§8a): assign every visible face — working faces from the beacon/owner
   recipes, state faces for the algorithm events in frame, the one reaction face by the
   who-takes-it rule (or a named exemption) — and pick the one register the turn deserves.
10. **Lay the neutral rug** (§7) with the catalog difficulty's stripe count, and
   **score the whole room's danger** (§7a) from the reference solution's verified bound,
   recording its variables, scope and any expected/amortized qualification in the notes.
11. **Place it in the house** (§5b): claim the next `locus`, record `from` / `to`, and
    check the neighbor contract (architecture, register-or-intensity, starring human,
    reaction family, beacon `variant:`) and the §13 two-cue test (`distinct_from:`).
12. **Write the probe** (§15): the four recall questions this room must answer, plus the
    one-sentence `trap` if the problem has a canonical wrong turn (§8b).

Emit the spec:

```yaml
room:
  problem: two-sum # catalog slug
  grammar: v2.19
  reference: one-pass hash map # designated reference solution
  setting: entry-hall-key-cabinet # from §5
  anchor:
    beacon: magnifying-glass # structure-star room (§4.3) — or `owner: badger`
    performer: prof-quest # the cast human performing it — `none` for owner and furniture anchors; both names for `two-walkers`
    variant: key-cabinet-hooks # the beacon's host in this room (§5b variant rotation)
    action: holding a magnifying glass over stored tag 2 as arriving tag 7 swings toward its hook
    face: flustered scramble — knees bent, arms juggling, mouth open, eyes and goggles turned to the tapping tags # reaction (§8a) — the tap is direct contact interrupting his verb
  support: [] # [{ owner|beacon, performer, doing, face }]
  witness: null # optional — a beacon-free human carrying the reaction: { human, doing, face }
  cast: [prof-quest] # every human in frame — performers and witness alike — most prominent first
  modifiers: [] # §3.3 cues staged on the data
  inferences: [] # §3.7: [{ id, evidence, consequence, participants: [canonical-human-id] }], at most one
  props: [] # §5 implementation props in play, by id, and where each is drawn (e.g. bare-hook: the empty hook under the lens)
  null_marker: null # optional — { doorway: diagonal, from: <the candidate tile> }
  data:
    - group: target 9 above unsorted input tiles [11,2,15,7] with zero-based positions [0,1,2,3]; stored 2 at index 1 meets arriving 7 at index 3
  event_effects:
    - { event: arriving 7 finds stored 2, evidence: 2 hangs on its hook before 7 reaches the lens, effect: the matched tags reveal zero-based answer [1,3] }
  oddity: the arriving 7 tag swings itself toward stored 2 and taps the lens — the only moving thing in the room
  tone: { register: quiet-suspense, intensity: medium, shape: single-pool } # §8a
  rug: { material: neutral-wool, stripes: 1 }
  danger: { complexity: O(n), bound: expected, assumptions: ordinary-hash-table, signature: continuous-green-growth-route } # §7a room state; worst case is not linear
  locus: arrays/hashing/3 # frozen address in the house (§5b) — never renumbered
  route: { from: arrays/hashing/2, to: arrays/hashing/4 }
  distinct_from: # §13 two-cue test — the neighbours and the axes that differ
    - { locus: arrays/hashing/2, axes: [anchor, setting, human, oddity] }
    - { locus: arrays/hashing/4, axes: [anchor, human, reaction-family] }
  trap: Destiny peeks from the boarded side door; repeated two-tag trials recede into its passage, inviting brute-force pair testing # §8b, optional
  probe: # §15 — what recall must return
    room: the entry hall with the key cabinet
    who: a human with a magnifying glass on one hook (Quest, as cast)
    impossible: arriving 7 swings toward stored 2 and taps the lens on its own
    means: one pass, and the complement is already on its hook
  notes: hash-map lookup IS the cabinet; zero technique rules fire, so the magnifying glass investigates (Quest cast by personality). Direct-contact rule fired — solo cast, so the performer takes the reaction (§8a). Complexity O(n) is expected under expected-constant hash lookup, not an unconditional worst-case claim. Element count 6: Quest, DATA tags, oddity, rug, environmental danger, optional trap.
```

`performer:` is always present, so validators can check it: owner-anchored rooms use
`anchor: { owner: badger, performer: none, action: ..., face: ... }` (owners perform
themselves), furniture-beacon rooms `performer: none`, performed-beacon rooms
`anchor: { beacon: sliding-window, performer: tya, action: ..., face: ... }`, and the
two-body beacon `two-walkers` names both performers, slow walker first
(`performer: [ness, tya]`). Co-anchors
use the `pair:` shape, two entries sharing one action, each with a face:
`anchor: { pair: [{ owner: buffer, performer: none }, { owner: buffer, performer: none }], action: ..., faces: [..., ...] }`
(faces in pair order; a beacon entry carries its performer) — each wears their working or
state face, and if the oddity touches the shared action at most one of the pair may take
the reaction face, counting against the room's one-reaction budget. Support entries are
`{ owner|beacon, performer, doing, face }` — state-face carriers with their state recipe,
a support human who witnesses with their reaction recipe; a **beacon-free witness** goes in
`witness: { human, doing, face }` instead (§3.4 rule 6), never in `support:`. `modifiers:`
lists the §3.3 cues in play and where each is drawn; `props:` lists the §5 implementation
props by id the same way (a prop not in `props:` is decoration and fails §8). `cast:` lists every human in frame,
performers and witness alike, so hallway neighbors can check the starring rule. Every spec
declares the grammar version it encodes against (`grammar:`). `inferences` is an array
of zero or one §3.7 entries: `id` selects the canonical contract, `evidence` names only
visible facts, `consequence` states its one/two-step inference, and `participants` lists
canonical human ids. The special participant id `cache-carrier-dog` is permitted only
for `cache-carrier`. Notes identify the supporting reference operation or supplied trace
and the additive element count after reusing existing data and furniture. An
inference-only human remains in `cast`; the dog does not. Absence of this
field in a pre-v2.3 spec means no inference cue, not permission to guess one.
Every new or revised v2.19 spec records
`event_effects: [{ event, evidence, effect, counterfactual? }]`, or an empty array when
no depicted event has a useful supported side effect. Each entry names one pictured
event, its reference or trace evidence, and only its actual visible after-state.
`counterfactual: true` is reserved for an explicitly staged wrong or omitted move and
its separate route; it must not read as the reference algorithm's output. The old
v2.18 `consequence_pair` field is historical and must not be used to force a pair in a
new room. Effects add no owner, beacon, oddity, or exempt density slot.
The spec is the reviewable
artifact; prompts (§12) are generated _from_ specs, never freehand.

---

## 11. Worked Examples

These are current authoring examples. They use neutral difficulty stripes and the
environmental danger of §7a; old published climb artwork remains legacy. Their runtime
claims describe the stated implementation and assumptions, which must be verified
against the selected reference before producing a problem-specific spec.

_Shown abbreviated: each example's full spec also carries the `locus` / `route` / `cast` /
`variant` / `distinct_from` fields §10 requires; the danger line here stands in for the
rest. Every example names its anchor as an owner or beacon, its performer as a casting
choice, its one reaction face (or an at-cap exemption with the element count), and — in
the probe's last answer — the code idea the student infers._

**Two Sum** — one-pass hash map · Easy

- Setting **entry-hall key cabinet** (hash map: the free-standing pegboard of hooks and
  tags). Anchor **`magnifying-glass`** (zero technique rules fire, §4.3) performed by
  **Prof. Quest** (cast by personality): the dinner-plate lens over the one hook where
  stored tag 2 reaches arriving tag 7 before 7 is hung — the structure's operation frozen — brush paused. No
  support. Data: numbered tags 11, 2, 15, 7 on a tray above zero-based indices 0, 1, 2, 3; the matching index pouch reads [1,3].
- Oddity: stored tag 2 lifts toward arriving 7 and taps the lens — the only moving thing in the room.
- Score: **quiet suspense, medium** — one pool of lamplight over the cabinet (§3b
  deep-source exception, named). Direct contact, solo cast: Quest takes the reaction —
  flustered scramble, knees bent, arms juggling, mouth open, eyes and goggles turned to the
  tapping tags.
- Rug: neutral, 1 stripe. Danger: continuous green growth — `O(n)`.
- Probe: the key cabinet hall · a human with a magnifying glass on one hook · two tags
  knotted, swaying toward the lens · **one pass, and the complement is already on its hook.**

**Longest Substring Without Repeating Characters** — sliding window + hash set + string · Medium

- Setting **compositor's bench** (string), key cabinet nested above it (hash set). Anchor
  **`sliding-window`** — one glassless wooden frame spanning four tiles, standing on the
  tile rail — performed by **Tya**, a hand flat on each upright; support **Buffer** (owner —
  strings fires) laying the next tile; modifier **duplicate detection** — the arriving
  tile is unmistakably identical to one already inside the frame.
- Oddity: the tag Tya hangs lands on an occupied hook and the hook shoves her frame
  forward — the shrink step, mid-shove.
- Score: **steady craft, medium**. Direct contact (`sliding-window` is not a state beacon):
  Tya takes the reaction — shock, O-mouth, body twisted toward the shoving hook — the
  frame in her hands still the beacon; Buffer stays serene beside her — the gag riding a
  true reaction.
- Rug: neutral, 2 stripes. Danger: continuous green growth — `O(n)`.
- Probe: the tile bench with the cabinet above · a girl in a window frame on a tile rail,
  a tortoise laying tiles · a hook shoving the frame forward · **expand right; when the
  tile is already in the set, advance left until it isn't.**

**Valid Palindrome** — two pointers on a string · Easy

- Setting **compositor's bench**, one long tile rail. Anchor **two Buffers at opposite ends
  of the rail** (owner combo, §3.5 — co-anchors; the two-pointer cue for strings, so no
  `long-arms`), each lifting the tile at his end and holding it up toward the other: the
  two tiles are identical; both have stepped over the flat punctuation tiles without
  touching them. No support. Beacon-free witness **Bruno** (`witness:`) one pace in on the
  side wall, one hand flat on the bench top.
- Oddity: the rail is **shortening from both ends** — each Buffer's trail of footprints
  runs on past the rail's end into empty air where rail used to be, and the rail's end is
  vanishing under Bruno's flat hand.
- Score: **steady craft, subtle**. Both Buffers hold serenity, half-lidded gaze along the
  shortened rail (never the witness, §3.5); Bruno takes the reaction — protective frown,
  brows down, mouth pressed tight, stance widened, chest turned to the vanishing rail end.
- Rug: neutral, 1 stripe. Danger: continuous green growth — `O(n)`.
- Probe: the long tile rail · two tortoises at opposite ends holding up matching tiles ·
  the rail shrinking from both ends · **`l` and `r` from the ends, skip non-letters,
  compare, step in.**

**Climbing Stairs** — 1-D DP · Easy

- Setting **pantry bin run**, one bin per step count `0…n`. Anchor **`big-head`** performed
  by **Leo** in its bottom-up tabulation state (cast for quiet recognition): his
  waist-to-sole lower body is exactly three times his waist-to-crown upper part, occupies
  about 75% of his total height, and his face/head and chest are about half canonical scale; one foot is planted at bin
  `0`, and at the current bin the fingertips of one hand span
  the two earlier jars' lids, the other hand steadying the empty jar in the current bin.
  Data: jars with numbered lids 1, 2, 3, 5 in the earlier bins (the table of earlier
  answers, §6 — the bin run _is_ the table; no notebook). Beacon-free witness **Bruno**
  (`witness:`) one pace in on the side wall, hands free and gaze aimed at the next jar.
- Oddity: the two earlier jars have tipped forward on their own and are pouring their
  pebbles through the air into the empty jar in the current bin — the new answer filling
  itself from the two before it.
- Score: **steady craft, medium**. Causal (his hand on the earlier jars sets them pouring):
  Leo keeps the calm upward-build state face (state beacon, never replaced); Bruno
  takes the reaction — protective frown, brows down, mouth pressed tight, stance widened,
  weight dropped, chest turned to the flying pebbles.
- Rug: neutral, 1 stripe. Danger: continuous green growth — `O(n)`.
- Probe: the pantry bin run · a boy whose waist-down lower body is three times his upper
  part, one foot at the base and one hand spanning the two earlier
  jars · jars pouring themselves into the new one · **`dp[i] = dp[i-1] + dp[i-2]`.**

**Coin Change** — DP · Medium

- Setting **locker wall** (the array's cubby variant — a different architecture from
  Climbing Stairs' pantry, which is not its hallway neighbor), one shallow cubby per amount
  `0…n`; a ladder of small results stands in the lower cubbies (data, not technique).
  Anchor **`big-head`** performed by **Ness** in its bottom-up tabulation state (cast for
  variety; the spread law keeps Leo off a second DP-direction room in the wing): her
  waist-to-sole lower body is exactly three times her waist-to-crown upper part, occupies
  about 75% of her total height, and her face/head and chest are about half canonical scale; one foot is at the base
  cubby, one fingertip rests on an earlier cubby's coin stack,
  the other hand reaching into the current cubby to place the fewest-coins stack — earlier
  cubbies visibly feeding it (freeze rule); coin jars (2, 5) at her feet. No notebook:
  the cubby wall _is_ the table of earlier answers. Beacon-free witness **Tya**
  (`witness:`) at the wall's end, a coin tray in her hands.
- Oddity: the amount-3 cubby is **bottomless** — Ness's reaching hand goes in to the
  shoulder and finds nothing, coins from the cubbies above trickling down through it and
  never landing: an amount no coins can build.
- Score: **steady craft, subtle** (its sibling Longest Substring runs the same register at
  medium — the second axis at work). Ness keeps the calm upward-build face (a state
  beacon is never replaced, §8a rule 1), fingertip still on the earlier cubby's coins, the
  reaching arm lost to the shoulder; Tya takes the reaction — shock, O-mouth, round eyes,
  body twisted toward the bottomless cubby.
- Rug: neutral, 2 stripes. Danger: orange heat shimmer and scattered embers — `O(amount × coin_types)`,
  the independent nested-work family; neither variable is silently replaced with n.
- Probe: the locker wall with a bottomless cubby · a girl whose waist-down lower body is
  three times her upper part, with a fingertip on
  an earlier cubby's coins · a hand lost to the shoulder in a bottomless cubby, coins
  falling through · **`dp[a] = min(dp[a - c]) + 1`; unreachable stays infinite.**

**Merge Intervals** — sort + intervals · Medium

- Setting **hotel booking board** (§5): one row's ledge, bookings as overlapping slats,
  a brass key on the hook at the row's end, no writing. Anchor **`booking-board`**
  performed by **Link** (cast for craft calm; chains clipped at his belt — not a list
  room) as the clerk at the **merge instant**: thumbs pressing two overlapping slats
  together into one longer slat, the brass divider rod parked at the fused slat's start.
  Modifier **sorting** as an earlier depth station: the booking cards already stacked by
  start day on the desk nearer the camera, the stack physically feeding the board (sort
  first, fuse deepest — ordered data, no performer of its own). Beacon-free witness **Ben**
  (`witness:`) at the desk's end, donut in hand.
- Oddity: the slat Link is fusing already spans **two bookings that never touch each
  other** — three made one through the middleman, under his thumbs.
- Score: **warm triumph, medium** — golden-hour key light entering past the viewer, raking
  down the depth stations to the board; rug in neutral shadow. Link holds the
  counting-focus working face (merge instant); Ben takes the reaction — wide-eyed surprise,
  brows shot up, mouth open, head and chest snapped toward the three-made-one slat.
- Rug: neutral, 2 stripes. Danger: green growth with golden cross-gusts — `O(n log n)`.
- Probe: the hotel board room · a clerk fusing two slats, cards stacked by start day on the
  desk · one slat covering two that never touched · **sort by start; if `start <= cur_end`,
  extend `cur_end`, else emit.**

**Meeting Rooms II** — sweep / active count · Medium

- Setting **hotel booking board** (Merge Intervals' hallway neighbor — a narrow night-desk
  alcove, brass keys, no window; a different human, a different reaction family). Anchor
  **`booking-board`** performed by **Bruno** (cast for steady strength) at the **sweep
  instant**: one hand sliding the brass divider rod across the board, the other holding
  out a key; slats sorted by start top to bottom (sorting modifier on the board itself).
  Data: four booking slats, three keys out.
- Oddity: the keys of every booking the divider currently crosses have leapt from their
  row-end hooks onto the divider's rod and ride along with it — the active set hanging
  from the sweep, the rod sagging in his hand.
- Score: **quiet suspense, medium** — one pool of desk-lamp light (§3b deep-source
  exception, named). Direct contact (`booking-board` is not a state beacon): Bruno takes
  the reaction — protective frown, brows down, mouth pressed tight, weight dropped under
  the load, chest turned to the sagging rod.
- Rug: neutral, 2 stripes. Danger: green growth with golden cross-gusts — `O(n log n)`.
- Probe: the night-desk board · a big man sliding the day divider, keys riding on it · keys
  leaping onto the rod by themselves · **sort starts and ends; sweep; rooms = max keys out
  at once.**

**Kth Largest Element in a Stream** — size-k min-heap over a stream · Easy

- Setting **trophy shelf with exactly 3 slots** in visible size order (k = 3, the watched
  top slot holds the _smallest_), a bin below; the parcel slot (the conveyor, §5) nested in the wall,
  parcels arriving through it. Anchor **`shelf-rank`** performed by **Ness** (cast for wry
  judging): one re-ranking instant — **one hand lifting the newcomer** (a trophy fresh out
  of the parcel just off the conveyor) **into its graded slot, the other already nudging
  the loser over the shelf's edge** toward the bin below (push and pop in one body; the bin
  holds earlier losers — past; parcels queue at the slot — future). Beacon-free witness
  **Leo** (`witness:`) on a stool at the shelf's end, sorting empty parcel boxes (the
  room's own business).
- Oddity: the two **larger** trophies have turned on their pedestals and are **bowing
  toward the smallest one** — the shelf celebrates its worst item, and that is the answer.
- Score: **hushed wonder, theatrical** — cool room, single spotlight from high above the
  shelf as the primary source (§3b deep-source exception, named); Ness holds the
  gatekeeper state face (keeping only the top is never replaced, §8a rule 1 — brows drawn
  down, chin tucked, lips pursed, eyes on the watched slot only, one hand lifting, the
  other nudging); Leo takes the reaction — caught thinking, brows up, finger to chin, head
  and shoulders tipped toward the bowing trophies.
- Rug: neutral, 1 stripe. Danger: green growth with golden cross-gusts —
  `O(log k)` per addition and `O(n log k)` for n additions; n and k remain distinct.
- Probe: the three-slot trophy shelf with the parcel slot · a detective lifting the
  newcomer in, tipping the loser out · the big trophies bowing to the small one · **keep a
  min-heap of size k; the top is the k-th largest.**

**Word Search** — DFS + backtracking on a grid · Medium

- Setting **tiled floor** as the **partition maze** (§5): one letter tile each, waist-high
  partitions between tiles wherever the letters do not continue the word, walked tiles lit
  (visited modifier, script-free). Anchor **Badger** (owner — DFS walks the grid; the walk
  beats the choice, §4.2) trenching tile-to-adjacent-tile to the bottom of one corridor,
  pickaxe mid-swing into the floor of the next open tile, a chalk X on the panel at the
  mouth of the corridor he abandoned; support **`sad-return`** performed by **Prof.
  Quest** (cast for the weary explorer), trudging back empty-handed out of that dead
  corridor along his own prints, the tiles going dark again behind him (the un-mark on
  return). Beacon-free witness **H** (`witness:`) one pace in on the side wall, both hands relaxed at his sides.
- Oddity: the word's final tile sits at the trench's deepest point — and it is the one
  tile Badger's headlamp beam bends around the corner to reach.
- Score: **quiet suspense, medium** — pools of headlamp light in a dim room (§3b
  deep-source exception, named; the bent beam is legal as the oddity's own impossibility).
  Badger determined (fixed); Quest carries the failure state face (palms out, shoulders
  dropped, walking); H takes the reaction — measured double-take, brows up, mouth closed,
  head and chest turned to the bent beam, one hand paused halfway to his chest.
- Rug: neutral, 2 stripes. Danger: multiplying flame fronts and smoke at room edges — exponential backtracking.
- Probe: the lettered maze floor · a miner badger trenching one corridor, an explorer
  coming back empty-handed · a headlamp beam bending round a corner · **DFS from each cell,
  mark, recurse on neighbours, un-mark on return.**

**Course Schedule** — BFS in topological order · Medium

- Setting **bike assembly stand** (§5a mandated analogy — overrides the graph room): a
  half-built bicycle clamped in the stand, loose parts on the floor, each strung to the
  parts it can't be built without with arrowhead-threaded string. Anchor **Gigabyte**
  (owner — BFS), just landed beside the stand: his first ripple ring has already passed
  the **wheel** — it hangs mounted, strings slack; the current ring is lifting the hub and
  fork off the floor together, one tier at once; frame and drivetrain lie untouched beyond
  (freeze rule). Ground up, one level at a time.
- Oddity: in the corner, three parts strung in a taut little circle **stay flat on the
  floor while his ripple passes under them** — the ring lifts everything else it touches,
  and these it cannot. The cycle: the bike that can never be built.
- Score: **comic chaos, theatrical**. Direct contact (his own ring is under them and they
  will not lift), solo cast: Gigabyte wears his full reaction — straining frustration,
  braced claws, brows knotted, mouth clamped, whole body straining at the unliftable
  circle. Say the bicycle whenever this room is described — _find your wheel first, take
  care of it, then the next level_.
- Rug: neutral, 2 stripes. Danger: continuous green growth — `O(V+E)`.
- Probe: the bike stand · a lizard's ground ripple lifting parts tier by tier · three
  looped parts the ripple passes under without lifting · **queue the in-degree-0 nodes;
  pop, decrement dependents, push the freed; a leftover loop means no order.**

**Rotting Oranges** — multi-source BFS on a grid · Medium

- Setting **tiled floor room** (Course Schedule's hallway neighbor — a cool tiled cellar;
  same owner, different human and register), a crate of oranges on each tile. Anchor
  **Gigabyte** (owner — BFS), mid-landing: **several ripple centres** (one per rotten crate)
  spreading and merging where they meet — oranges inside the rings already shrivelled and
  dented, the current ring's mid-turn, the outer ones round and glossy (shape, not
  colour, carries rot — grayscale-safe); beacon-free witness **Link** (`witness:`, cast
  for the wince), a broom against his shoulder, beside the nearest crate at the frame's
  edge (the cellar's own business, claiming no meaning).
- Oddity: the crates inside each ring have **sunk into the floor, deeper the nearer the
  centre** — lids flush with the tile at the source, only the outer ring's crates still
  standing — and you can count the rings: 4, Gigabyte's tail resting on the fourth. The
  answer is the ring count.
- Score: **quiet suspense, medium** — door-side wash, dust in the air; Gigabyte hunger-joy
  (fixed); Link takes the reaction — wince, shoulders up, teeth showing, head turned to
  the sinking crates, flinching back from the ring turning the oranges beside him.
- Rug: neutral, 2 stripes. Danger: continuous green growth — `O(m·n)`.
- Probe: the orange cellar · a lizard's ripples from several centres, crates sinking ring
  by ring · a tail resting on the fourth ring · **seed the queue with every rotten cell;
  BFS in rounds; minutes = rounds; any fresh left means −1.**

**N-Queens** — backtracking with a validity check · Hard

- Setting **tiled floor**, a 4×4 board (the small example); crowned figurines on rows 1–2
  already placed, footprints leading to them; the tray of remaining figurines at the
  board's edge (one DATA group with the placed figurines). Anchor **`sad-return`** (the
  backtracking-family beacon anchors over a choice space, §4.2) performed by **Dex**:
  walking back empty-handed along his own out-and-back prints from **row 4**, where every
  column failed, palms out. Support **`null-doorway`** performed by **Leo** at the row-3
  candidate tile (near third of the plate): the invalidity recoil — figurine held back
  against his chest in the withdrawn hand, head pulled back, weight back and away from
  the doorway; marker **Mr. Null**, the flat static cut-out, visible through a
  free-standing **diagonal doorway** (built: jamb bolted to the tiles, door swung open) in
  the far third, on the drained-tile line from Leo's candidate tile — why that placement
  is invalid. Null and the sad return share no sightline (§3.5): Leo's recoil is the skip,
  Dex's walk is the pop.
- Oddity: the placed figurines cast **long shadows along their attack lines, against the
  light** — and the row-2 figurine's diagonal shadow is still crawling, across the tile
  Leo recoiled from and out through the diagonal doorway, stopping dead at the threshold a
  pace short of Mr. Null's feet. (No static anywhere but Mr. Null, §9.)
- Score: **quiet suspense, medium** — one pool of lamplight (§3b deep-source exception,
  named; the wrong-way shadow is the oddity's own impossibility). Dex keeps the failure
  state face; Leo keeps the invalidity recoil; Mr. Null blank; **state-forward exemption
  (named, at cap):** element count 7 — Dex, Leo, Mr. Null, the figurines with their tray,
  the shadows, rug, room danger — so no witness fits; every body in frame carries an inference.
- Rug: neutral, 3 stripes. Danger: distant volcanic ash and lava glow approaching the threshold — `O(n!)`.
- Probe: the board room with attack shadows · a wizard boy trudging back empty-handed from
  a row, a small boy recoiling from a tile with a static figure in a diagonal doorway
  beyond it · shadows crawling against the light down the attack lines · **place one per
  row; skip any column Null's doorway frames; when a row has none left, pop and try the
  next.**

**Binary Search** — classic · Easy

- Setting **pantry bin run** of glass jars in a corridor whose two side walls are
  **sliding partitions** — the discarded halves outside them, dim. Anchor
  **`too-hot-too-cold`** performed by **Bruno** (cast for the wide recoil and two free hands): bare palm on the **fourth of seven jars** — the exact middle of what remains —
  recoiling, too hot, steam curling off that jar, while the partition on the hot side has
  already slid in behind his shoulder (past) and the remaining half ahead stands narrower
  (future); the other free hand already pushing the hot half's partition away.
  Data: seven glass jars graded from frost-rimed to steaming along the run (temperature is
  the value — the sorting modifier, no numerals; §6 sorted-run clause), the middle jar
  under his palm. Beacon-free witness **Ness** (`witness:`) one pace in on the side wall,
  hands free and gaze on the self-cutting grooves.
- Oddity: the floor shows parallel grooves where the partitions stood before — each pair
  exactly half as far apart as the last — and the newest pair is **still cutting itself
  into the tiles**, closing toward his boots: the room halving again.
- Score: **quiet suspense, medium** — one pool of light down the narrowing run (§3b
  deep-source exception, named). Bruno holds the comparison recoil (a state beacon — head
  jerked back, brows up, mouth open, palm ON the jar; the "too cold" mirror is lean in,
  brows knotted, lips pursed); Ness takes the reaction — doubting lean, chin tucked, one
  eye slitted, mouth pulled to one side, weight back on the far hip, head turned to the
  self-cutting grooves.
- Rug: neutral, 1 stripe. Danger: a cool draft and localized moving dust — `O(log n)`.
- Probe: the narrowing pantry · a muscular man recoiling from the steaming middle jar · grooves
  halving themselves across the floor · **`lo, hi`; test `mid`; move past it on the wrong
  side.**

**Search in a Binary Search Tree** — BST lookup · Easy

- Setting **stairwell landing** — the split staircase, three landings visible; each
  landing's newel post carries a numbered tile (the node's value). Anchor
  **`split-staircase`** performed by **H** (cast for appraisal and the adult frame — at
  full height on the middle landing he _is_ the depth-scale body, a flight above his head
  and one below his feet): facing down the well, one boot on the chosen flight, the other
  hand a flat palm toward the rejected flight with the target tile lying on it, one eye
  slitted from the landing's numbered newel to the tile; the flights he rejected higher
  up hang dark and roped. Beacon-free witness **Ben** (`witness:`) on the well floor below,
  donut in hand.
- Oddity: the flight H is rejecting at this landing is **folding itself flat into the
  wall** as he turns from it — mid-fold, like a painted stair — so the well behind him is
  becoming a single straight run.
- Score: **quiet suspense, subtle** — door-side wash down the well. H holds the comparison
  squint (a state beacon — chin tucked, one boot on the chosen flight, palm to the
  folding one); Ben takes the reaction — wide-eyed surprise, brows shot up, mouth open,
  head and chest snapped up toward the folding flight, grip loosened, donut forgotten.
- Rug: neutral, 1 stripe. Danger: a cool draft and localized moving dust — `O(h)` for height h. The cool-draft signature applies to a guaranteed balanced
  tree with `h = O(log n)`; without that guarantee, the worst case is `h = n` and the
  room uses continuous green growth.
- Probe: the split stairwell · a tall man at a numbered landing, boot on one flight, palm
  to the other · the rejected flight folding itself into the wall · **compare at the node;
  go left or right; the other subtree is gone.**

**Sort an Array (Merge Sort)** — divide & conquer · Medium

- Setting **pantry / long table** at the light-source end of a bin run (array). Anchor
  **`minions`** performed by **Bruno**: full-size Bruno at the long table's centre,
  **arms out at waist height, palms up, ready to combine**. One uniformly half-size Bruno
  (same tee and beard, head-top at Bruno's waist) returns laughing with a basket of
  already sorted jars, held out in both hands at arm's length (`minion-basket`). The
  other completed basket already rests beside Bruno's receiving hand; the remaining
  unmerged jars lie ahead. These jars and baskets are one DATA group.
- The Sorting collection's binding **height lineup** forms a second comparison DATA
  group: canonical Tya, Dex and Ness stand in one grounded row, Tya shortest at
  screen-right, Dex next and Ness tallest at screen-left, the same row receding toward
  the light. Their height order makes the compared small-to-large values explicit;
  identities carry no meaning. They hold closed-mouth waiting posture, never reactions.
- Oddity: the jars from the two returned baskets **slide themselves fronts first into
  Bruno's open hands**, meeting in one small-to-large run. The direct contact lets the
  main performer's one reaction replace the non-state receiving face; no extra witness.
- Score: **warm triumph, medium** — golden wash and settled dust. Bruno takes a protective
  frown at the self-moving jars touching his palms: brows down, mouth pressed tight,
  shoulders braced, gaze on the arriving fronts. The returning minion alone laughs,
  eyes crescent and basket out; the canonical lineup keeps its closed-mouth posture.
  The contrast line names all mouths. Element count 7: Bruno, matching-minion group,
  jars/baskets DATA, height-lineup DATA, oddity, rug and environmental danger.
- Rug: neutral, 2 stripes. Danger: green growth with golden cross-gusts — `O(n log n)`.
- Probe: the long table with a half-size strongman and canonical height lineup · a main
  human receiving two sorted fronts, a smaller copy returning a basket · jars merging
  themselves into his hands · **split in half, sort each half, merge by comparing fronts.**

**Daily Temperatures** — monotonic stack · Medium

- Setting **pantry bin run** (days) with a **height lineup of canonical people-as-data**
  along it — Tya, Dex and Ness, each exact to the supplied character sheet, as the stack
  of days still waiting, heights decreasing toward the exposed near end, the row receding
  toward the light (§6, one DATA group of 3). Anchor **`taller-arrival`** performed by
  **H**: striding in at the exposed end, taller than all three, brows up, mouth closed with
  the corners up, chin up, chest forward; Tya, Dex and Ness a half-pace aside, resigned,
  because this arrival pops the whole exposed stack. Beacon-free witness **Link**
  (`witness:`) at the bin run's far end, a broom
  on his shoulder.
- Oddity: every figure stepping aside casts a shadow that **falls toward H, against the
  light** — and the shadows are still lengthening toward his boots as they step; their
  answer is him.
- Score: **steady craft, medium** — warm even wash from the door. H holds the arrival face
  (a state beacon); the yielding figures carry the yielding posture state (lids down,
  half-turn away; the prompt carries the lineup line); Link takes the reaction — wince,
  shoulders up, teeth showing, head turned to the wrong-way shadows.
- Rug: neutral, 2 stripes. Danger: continuous green growth — `O(n)`.
- Probe: the bin run with a row of people by height · a tall man arriving, short ones
  stepping aside · shadows crawling toward him against the light · **while the top is
  shorter, pop it and answer it with today; push today.**

**Container With Most Water** — converging two pointers · Medium

- Setting **pantry / locker wall** with six tall bottles of different heights standing in
  the bins (the row no wider than the span). Anchor **`long-arms`** performed by **Bruno**
  (cast for variety and frame): arms three times canon length, elbows locked, horizontal
  at shoulder height, one hand flat on the end bottle each side, head turned to the hand on
  the shorter side (the next move), the other hand still anchored.
- Oddity: a flat-topped **sheet of water stands between his two hands**, level with the
  shorter bottle, held by nothing — the area, made visible.
- Score: **steady craft, medium**. Direct contact (`long-arms` is not a state beacon):
  Bruno takes the reaction — protective frown, brows down, mouth pressed tight, weight
  dropped, chest turned to the standing water; the stretched arms keep the beacon legible,
  and the prompt carries the limb contrast line.
- Rug: neutral, 2 stripes. Danger: continuous green growth — `O(n)`.
- Probe: the bottle wall · a big man spanning the row with long arms · water standing
  between his hands · **`l, r` at the ends; area = width × min; move the shorter side in.**

**Random Pick Index** — reservoir sampling · Medium

- Setting **pantry bin run** (the array), several bins holding the same jar (the target's
  duplicates). Anchor **`shuffled-deck`** performed by **Dex** (cast for chance) at the
  **reservoir instant**: walking the run with a loaf-sized face-down deck fanned in one
  hand — one card per matching jar passed so far — the other hand holding one card drawn
  blind high at full arm's length, head turned fully away, eyes shut. Beacon-free witness
  **H** (`witness:`) one pace in on the side wall, a crate against his hip.
- Oddity: as he passes each matching jar, a new card slides out of the jar and **into the
  deck on its own**, and the deck **re-shuffles itself** in his hand.
- Score: **hushed wonder, medium** — the deck's pale glow as the single source (§3b
  deep-source exception, named). Dex keeps the blind draw (a state beacon is never
  replaced); H takes the reaction — measured double-take, brows up, mouth closed, head and
  chest turned to the self-shuffling deck, one hand paused on the crate.
- Rug: neutral, 2 stripes. Danger: continuous green growth — `O(n)` per pick.
- Probe: the bin run with repeated jars · a wizard boy drawing blind from a deck, head
  turned away · cards sliding into a self-shuffling deck · **walk once; on the k-th match,
  keep it with probability 1/k.**

**Shuffle an Array** — Fisher–Yates · Medium

- Setting **pantry bin run** (the array), one card standing in each bin (Random Pick's
  hallway neighbor — a brighter, whitewashed pantry, a window; a different human, a
  different reaction family). Anchor **`shuffled-deck`** performed by **Leo** (cast for
  variety; not Dex, who stars next door) at the **shuffle instant**: head turned fully
  away, eyes shut, one card drawn blind from the fanned face-down deck and held high at
  full arm's length, his other hand visibly supporting the fanned deck above the current bin; modifier **visited** — the cards in the bins already passed lie
  face-down; no divider. Beacon-free witness **Tya** (`witness:`) at the run's far end.
  Data: the cards in the bins (≤4 face-up) and the deck.
- Oddity: the upper cards are **riffling themselves in mid-air** above the deck
  still supported in Leo's other hand; the held base keeps the blind-draw cue intact.
- Score: **comic chaos, medium** — warm even wash from the door, the riffling deck the one
  moving thing. Leo holds the blind-draw state face (head away, eyes shut, brows high,
  mouth a small "o"); Tya takes the reaction — shock, O-mouth, body twisted toward the
  self-riffling deck.
- Rug: neutral, 2 stripes. Danger: continuous green growth — `O(n)`.
- Probe: the pantry with face-down cards behind him · a boy drawing a card blind, head
  away · the upper cards riffling above the held deck · **for `i` from the end, draw `j` blind in
  `[0, i]`, swap.**

**Subsets** — enumeration over a decision tree · Medium

- Setting **pantry bin run** (the array: three jars) whose floor opens into **Badger's
  branching tunnel** — each fork is take-or-skip the next jar, the tunnel forking again at
  every depth (not a maze: no failing branch). Anchor **Badger** (owner — DFS over the
  decision tree, §4.2): mid-tunnel in the still-open branch, pickaxe mid-swing, the
  finished forks behind him each ending in a **basket sitting unheld on the floor** holding
  the jars gathered down that path (a collected leaf — no chalk X, nothing failed). Data:
  the three jars in the bins. Beacon-free witness **Leo** (`witness:`) one pace in on the
  side wall, a ladle in hand.
- Oddity: the baskets at the finished tunnel ends are filling with jars that are **still
  standing in the pantry bins above** — every jar is in its bin and in several baskets at
  once.
- Score: **steady craft, subtle** — even wash into the tunnel mouths. Badger determined
  (fixed); Leo takes the reaction — caught thinking, brows up, finger to chin, head and
  shoulders tipped toward the doubled jars.
- Rug: neutral, 2 stripes. Danger: multiplying flame fronts and smoke at room edges — `O(2ⁿ · n)`.
- Probe: the pantry with the forking tunnel · a miner badger tunneling a branching tunnel,
  baskets at every finished end · jars in their bins and in the baskets at once · **at
  each item take it or skip it, recurse both ways, collect at every leaf — choose, recurse,
  unchoose.**

**Assign Cookies** — greedy · Easy

- Setting **pantry** with a **graded row of cookie jars** on the counter, small to large
  (the sorting modifier — size is the value). Anchor **`greedy-grab`** performed by
  **Ben** (cast for decisive joy; a one-handed beacon): the smallest jar that still
  satisfies the current child already closed in one hand, a gap in the row where it stood,
  eyes on the jar not the row; his other hand keeps the canonical donut clear of the data.
  His torso turns toward the next child while the working hand finishes the current choice.
  Data: the jars; and canonical Tya, Dex and Ness as people-as-data by height, waiting in
  order at the counter's end, exact face, hair, costume and palette, posture only — the
  second group, because both orders are the insight. Beacon-free witness **Quest**
  (`witness:`) mid-depth beside the lineup, a tray in his
  hands.
- Oddity: the gap in the jar row **closes itself behind his hand** — the jars sliding
  together so no gap ever stays.
- Score: **warm triumph, medium** — golden wash, dust motes. Ben holds the decisive grab (a
  state beacon); Tya, Dex and Ness hold the waiting posture (the lineup line in the
  prompt); Quest takes the reaction — flustered scramble, mouth open, eyes and goggles
  turned to the closing gap.
- Rug: neutral, 1 stripe. Danger: green growth with golden cross-gusts — `O(n log n)`.
- Probe: the pantry with a graded row of cookie jars and Tya, Dex and Ness in line · a big kid
  grabbing the smallest jar that will do, a gap in the row · the gap closing itself ·
  **sort both; for each child take the smallest cookie that satisfies them, move on.**

**Reverse Linked List** — pointer reversal · Easy

- Setting **chain workshop** (linked list): one chain across the ceiling, each link clipped
  only to its next. Anchor **`re-link`** performed by **Tya** (cast for variety and her
  crisp focus; the spread law keeps the old owner off the first list room of the wing) on
  a step-stool, steady hands on the live link, re-clipping it to point back at the link
  before it; modifier **reversal** riding on the chain — the links behind her already
  clipped the other way, the whole row turned about, the links ahead still pointing
  forward. Beacon-free witness **Ben** (`witness:`) one pace in on the side wall, donut in
  hand.
- Oddity: the re-clipped links behind her have **swung to hang from the ceiling by their
  other end** — the chain re-hanging itself link by link as she passes, so it now reads
  from the far wall toward her.
- Score: **steady craft, subtle** — even warm wash, sleeves rolled. Tya holds live-link
  calm (brows level, closed-mouth smile, steady hands); Ben takes the reaction — wide-eyed
  surprise, brows shot up, mouth open, head and chest snapped toward the re-hanging chain.
- Rug: neutral, 1 stripe. Danger: continuous green growth — `O(n)`.
- Probe: the chain workshop · a girl on a stool re-clipping one link to point back · the
  chain re-hanging itself from the other end · **`prev, curr, nxt`: point `curr` back at
  `prev`, step forward.**

**Number of Connected Components** — union-find · Medium

- Setting **detective case room** (graph: the edge list as photos joined by taut string on
  the corkboard), its floor a dining hall of **family tables** — one table per component
  so far, each carrying its own cluster of objects (mugs, plates, bowls), a single larger
  chair at each head, no one seated. Anchor **`family-table`** performed by **Dex**
  (cast for variety): pushing two tables together for the string pair he has just read, a
  seam between them, one hand flat on each, the smaller group's chairs dragged up toward
  the head chair (path compression). Beacon-free witness **Ness** (`witness:`) mid-depth
  beside the corkboard, a pin in her fingers.
- Oddity: the corkboard strings between photos whose tables are **already joined** have
  untied themselves and hang slack — only the strings between different tables still hold
  taut: exactly the joins left to do.
- Score: **warm triumph, medium** — golden wash over the joined tables. Dex holds joining
  joy (brows soft, closed-mouth smile, chin up, arms wide, a hand on each table); Ness takes
  the reaction — doubting lean, chin tucked, one eye slitted, mouth pulled to one side,
  head turned to the self-untying strings, free hand half-raised.
- Rug: neutral, 2 stripes. Danger: continuous green growth — `O(n + e α(n))` amortized with path compression and union by rank/size;
  the green near-linear family preserves the inverse-Ackermann factor in the explanation.
- Probe: the case room with a hall of tables · a wizard boy pushing two tables together,
  a hand on each · strings untying themselves between tables already joined · **union each
  edge; skip when `find(u) == find(v)`; components = roots left.**

**Combination Sum** — backtracking with pruning · Medium

- Setting **pantry bin run** of candidate jars (2, 3, 6, 7 — the sorting modifier, small to
  large) whose back wall opens into **several branch corridors**, one per candidate, that
  candidate's jar at each mouth. Anchor **`sad-return`** performed by **Link** (cast for
  variety; chains at his belt): walking back empty-handed along his own out-and-back prints
  out of the corridor where the jars he carried in overshot the target — those jars left
  strewn inside it. Support **`barrier`** performed by **Prof. Quest**: one hand lowering a
  striped sawhorse across the mouth of the next corridor — whose jar alone is bigger than
  what remains — while his body already turns to the open corridor beside it, no footprints
  beyond the bar. Beacon-free witness **Dex** (`witness:`) one pace in on the side wall.
- Oddity: the jars Link left in the overshot corridor are **rolling back out on their own
  and climbing into their pantry bins** — the state restoring itself as he walks away.
- Score: **quiet suspense, medium** — one pool of light at the corridor mouths (§3b
  deep-source exception, named). Link carries the failure state face; Quest the
  cut-before-entering face (both state beacons, never replaced); Dex takes the reaction —
  sheepish oops, shoulders to ears, half-smile, eyes down at the rolling jars (the mess is
  in frame).
- Rug: neutral, 2 stripes. Danger: multiplying flame fronts and smoke at room edges — exponential backtracking.
- Probe: the pantry with branch corridors · a boy coming back empty-handed from one
  corridor, an explorer barring the next before walking it · jars rolling home on their own
  · **sort; for each candidate: if it exceeds the remainder, stop; else choose, recurse
  with the remainder, unchoose.**

**Linked List Cycle** — Floyd's fast and slow pointers · Easy

- Setting **chain workshop** (linked list): the chain across the ceiling runs into its own
  earlier link — a loop — and the walkers follow it on the floor below. Anchor
  **`two-walkers`** performed by **Ness** (slow walker, first in `performer:`) and
  **Bruno** (fast walker): Ness stopped mid-stride, head down at the print about to be
  landed in, brows up, mouth slightly open, weight caught on the back foot; Bruno a lap
  behind on the same ring with strides twice as long — one of his prints for every two of
  hers — arms pumping, eyes on her back, his next print about to land in hers. Beacon-free
  witness **Prof. Quest** (`witness:`) one pace in on the side wall, a coil of chain in his
  arms.
- Oddity: the chain overhead runs into its own earlier link and **the weld there is
  glowing** — the only glow in the room, the one light the §3b law lets the oddity break.
- Score: **quiet suspense, subtle** — door-side wash along the chain. Ness carries the
  been-here-before state face, Bruno the fast walker's stride (one beacon, two bodies);
  Quest takes the reaction — flustered scramble, knees bent, arms juggling the coil, mouth
  open, eyes and goggles turned up to the glowing weld.
- Rug: neutral, 1 stripe. Danger: continuous green growth — `O(n)`.
- Probe: the chain workshop with a chain that loops · a girl stopped on her own print, a
  big man a lap behind with double strides · the self-weld glowing · **slow one step, fast
  two; if they ever meet, there is a cycle.**

---

## 12. Prompt Assembly

Every render prompt is built from the spec, in this order, matching the house Veo/image
conventions (paste-ready, `[STYLE]` verbatim, §3.6 paste blocks verbatim and unedited).

**Budget (binding).** Image models attend to the head of a prompt and lose the tail.
Use **≤380 words beyond `[STYLE]`** for an ordinary one-performer room. A reviewed
six-object v2.4 additional room may use **≤540 total words** to keep its data,
reaction and hazard explicit; cut decorative description before evidence. Each
additional support performer adds at most 75 words. `[STYLE]` is the fixed block below and is **not** counted against the ordinary
room's budget (it is identical in every prompt), `[SETTING]` ≤35, `[OWNER]` ≤60, `[BEACON]` ≤45 (its §3.6 block +
one action clause + one face tell ≤12 words; a proportion beacon's contrast line may run
12 words over), `[CAST]` ≤30, `[WITNESS]` ≤45, `[NULL]` ≤30, `[MODIFIERS]` + `[DATA]` ≤35
together, optional `[EFFECTS]` ≤40, `[ODDITY]` ≤25, `[TONE]` ≤40, `[RUG]` ≤20, `[DANGER]` ≤75 or legacy `[CLIMB]` ≤25,
`[TRAP]` ≤15, `[TEXTURE]` ≤36 for five concise details. When a
face must be compressed, keep the §8a(a) tell and drop the brow/lid clauses first. If the
model's limit is lower than the assembled prompt, compress `[TEXTURE]` to five short
surface or injury details and remove other decorative wording, then remove an optional trap or
inference from the spec and regenerate. A reference-required
modifier, fired owner/beacon or mandatory reaction witness cannot be silently dropped.
When the depicted event has a supported §1.8 effect, preserve its visible resulting
state while shortening scenery. Do not add an effect that the trace does not support,
or a second person just to create a contrast.
Recheck every semantic requirement and the density ledger after shortening; if the full
proof still does not fit, change the composition or withhold the render.

An optional `[INFERENCE:<id>]` block (§3.7) follows `[EFFECTS]` when present (otherwise
`[DATA]`) and precedes `[ODDITY]`.
It uses at most 80 words within the existing room budget, including any additional
participant's canonical look and single face recipe. Keep the complete visual proof and
the confusable-with guard; if it will not fit, remove the optional cue from the spec and
regenerate, rather than truncate its evidence. Its table's 4:3 `prompt` is for the
standalone study card only and is never pasted as a second setting inside a room.

```
[STYLE] Handcrafted 1:12 miniature diorama stop-motion still — soft rounded forms, expressive faces, cinematic
one primary key light placed according to [TONE] and §3b, deep focus
(near rug to far wall sharp, no bokeh) — chibi "Big O City" character canon, realistic
human-scale interior, single primary light source (temperature set by [TONE]), eye-level
camera from the doorway, 16:9; traversable foreground, middle ground, and far-room depth.
No captions, signage, or readable text except numerals,
single letter tiles, arithmetic symbols, small arrowheads, and canonical costume text.

[SETTING] <one sentence: room type + built-in structure furniture from §5 + locus identity
+ a clear near-to-far floor route and receding architecture; a free-standing pegboard
only in a hash-map room; the booking board carries no writing>
<the anchor next — an owner anchor is one [OWNER] block; a performed anchor is its [CAST]
block then its [BEACON] block; supports follow in the same shapes>
[OWNER:<NAME>] <paste the §3.6(a) block> — <frozen mid-ACTION with past+future evidence,
focal point if anchoring; face written as its §8a(b) RECIPE, never the emotion noun alone>
[CAST:<HUMAN>] <paste the §3.6(b) block — LOOK ONLY: no prop, no verb, no technique, no
face; Link's chains at the belt unless he performs `re-link`>
[BEACON:<id> performed by <HUMAN>] <paste the §3.6(c) block> — <one frozen mid-ACTION
clause with past+future evidence, the thumbnail tell named (§3.2 classes)>; <the
performer's face: the §8a(a) tell plus the working recipe, or the state recipe the event
demands — or, when §8a rule 1 fires, the performer's reaction recipe in its place, aimed
at the oddity>. <For `big-head`: choose "Only <performer> and any dimension twin have
the wide, tall oversized head" for top-down or "Only <performer> and any dimension
twin have the waist-down 3:1 lower body" for bottom-up; for
`rolled-sheet`: "Only <performer> and any dimension twin have the waist-down 3:1 lower body"; for
`long-arms`: "Only <performer> has stretched arms";
every other figure keeps canonical chibi proportions.>
(a furniture beacon: [BEACON:<id>] <paste block> — <where it stands, what state it shows>)
[WITNESS:<HUMAN>] <only when the spec has `witness:`> <paste the §3.6(b) block> — smaller,
beacon-free, one to two paces inside on a side wall or mid-depth beside the data, <what
they are doing in the room's own business>, their §8a(c) reaction recipe, gaze and body
aimed at the oddity.
[DIMENSIONS] <Arrays/DP only when the designated Go solution has a 2-D or 3-D array:
the original and its full-size identical copies, their distinct row/column or
origin/axis positions, and the same technique-bearing body silhouette.>
[NULL] <only when the spec has `null_marker:`> <paste the §3.6(a) MR. NULL block> —
perfectly still inside an open <row|column|diagonal> doorway at the far end of one
straight line of drained, patternless tiles from <the candidate tile>; touches nothing;
no expression; nothing else in the room static-textured.
[MODIFIERS] <each §3.3 cue and where it is drawn — the sorted run, the piles, the divider,
the cup or tank, the twin, the face-down passed bins — and each §5 implementation prop in
`props:`, drawn as a state of the furniture (the capped rail, the bare hook, the peg's
height)>
[DATA] <the one staged group per §6 — objects, or people as data described as "2–3
distinct canonical humans chosen from Tya, Dex, Ness and H, exact face, hair, costume,
accessories and palette from their supplied character sheets, one straight row by height
receding toward the light with the shortest at screen-right and heights increasing
toward screen-left, posture state only; no anonymous stand-ins, grey mannequins,
duplicates or invented characters">
[EFFECTS] <only for the spec's `event_effects`: show each pictured event's verified
resulting state with its causal evidence, reusing existing bodies and props. Omit this
block when `event_effects: []`. Keep a wrong-turn counterfactual visibly separate from
the correct reference path. Preserve one focal action, one oddity, canonical faces,
the full input/target, and the density budget; no generic happy/sad symbols.>
[INFERENCE:<id>] <only when the spec has an inference: the complete §3.7 relationship,
one consequence, visible before/after or shared-object evidence, the nearest-confusion
guard. Existing participants keep their already-assigned face; a new human begins with
the §3.6 canonical look then one state recipe; the dog is uncostumed, golden and
floppy-eared with a shallow fitted tray. For aged-wait, explicitly name the canonical
identity retained in the older live body and younger unframed photograph.>
[ODDITY] <the impossible detail, touching the anchor's action — an event, never a blocked
opening>
[TONE] <register + intensity from §8a>: <key-light temperature and shape, air; window
weather only if a window exists>. <If the §3b deep-source exception is invoked, name it
here.> <If any reaction face, or more than one distinct state face, is present:> Only <X>
reacts (<X's mouth state>); <each other character by name>: <mouth state, eye state>.
<If canonical people-as-data are present:> The lineup members keep their canonical
identities and hold only their posture state. <If minions are present:> Only the returning
minion laughs; the working minion's face is
hidden; the main human's lips are parted, not laughing.
[RUG] Neutral undyed rug with <1|2|3> border stripes, underfoot, one full stripe
band clear, understated. No difficulty color.
[DANGER] <verified complexity, bound qualification and exact §7a environmental signature>;
<one physical hazard shape and intensity that reads in grayscale>. Keep the room
walkable, the anchor/data unobscured, and the primary light unchanged. No stairs,
tree, diagram, complexity text, or framed wall picture for runtime.
[CLIMB] <only for a recorded §7a legacy-room exception, in place of [DANGER]> On a
side wall, a modest unlit framed picture of the verified time-bound's climb shape;
no letters, equations, or competing runtime cue. In a reviewed O(n) picture whose
brief requests walkers, add two or three tiny painted minions ascending inside the frame.
[TRAP] <only when the spec has `trap:`> At flank, cobwebbed boarded door ajar;
tiny horned Destiny peeks from behind its leaf; a dim recess physically hints the
wrong action in `trap:` without equations or labels.
[TEXTURE] <at least five distinct small §9 details on varied surfaces or people,
at least one beside an existing meaningful spot; keep them below the anchor,
preserve evidence, and obey the §6 empty-cell limit.
Any artist picture is painted on or hung on an interior wall; the room itself stays 3D.>
```

**Block order** follows the read path and is fixed: `[STYLE]` → `[SETTING]` → **for the
anchor:** its `[CAST:<performer>]` block, then its `[BEACON:…]` block (an owner anchor is a
single `[OWNER:…]` block — owners have no cast block) → the same pair for each support, in
§4 order → `[WITNESS:…]` (its look is inside the block; no separate cast block) →
`[NULL]` → `[MODIFIERS]` → `[DATA]` → optional `[INFERENCE:…]` → `[ODDITY]` → `[TONE]` → `[RUG]` → `[DANGER]` or recorded legacy `[CLIMB]` →
`[TRAP]` → `[TEXTURE]`. Each `[BEACON:… performed by <HUMAN>]` names its performer, and the matching
`[CAST:<HUMAN>]` block immediately precedes it. **A `pair:` renders as one block** —
`[OWNER:BUFFER ×2]`, or `[BEACON:<id> performed by <A> and <B>]` after both `[CAST]`
blocks (`two-walkers` always renders this way) — naming both bodies, the one shared
action once, and the two faces in pair order.

**Face ownership — one recipe per human, in one place.** A performer's face lives in the
`[BEACON:…]` block (an owner's in `[OWNER:…]`, a beacon-free witness's in
`[WITNESS:…]`); a `[CAST:…]` block carries **look only** — if a cast block mentions a
prop, a verb, a technique, or a face, return to §3.4. When §8a rule 1 fires, the reaction
recipe _replaces_ the working recipe in that `[BEACON:…]` block — never two recipes for one
human in one prompt. One prompt = one room = one action. If the prompt joins two actions
with any conjunction — "and", "while", a comma splice — in one OWNER or BEACON block,
return to §4.

**Canon blocks are unedited.** Every `[OWNER]`, `[CAST]`, and `[BEACON]` block begins with
its §3.6 text verbatim (§13 Canon law). Where the model accepts reference images, every
`[OWNER]` and `[CAST]` block is accompanied by that character's canonical sheet (front +
profile); the paste block still appears in text. A plate whose human or owner is not
recognizable beside the sheet at thumbnail fails the Canon law.

**Reference hierarchy for additional stills.** The authored room spec controls the
algorithm and literal data; the canonical character sheets control identity, costume,
and proportions; the prior room plates control the recognizable setting and material
family. A prior plate's mistake does not become a new rule. Name each image's role in
the prompt, then compare the new plate beside the spec, sheets, and older plates. A
new composition may move the camera and deepen the room, but it must show the same
cast and one problem-specific action without copying a prior plate's wrong cue.

For `aged-wait`, the canonical look still begins the block unchanged; the inference block
adds only the authorized age transformation and comparison photograph. Identity, costume
and any technique-bearing proportions must survive. A new inference participant's face
lives once in `[INFERENCE]`; a participant already assigned in `[BEACON]` or `[WITNESS]`
does not receive another face recipe there.

Output files follow the existing pipeline: webp at **1376×768** published to
`memory-scenes/problems/<category>/<slug>.webp` (extra variants use the
`<slug>/<name>.webp` folder shape) — see the memory-room publishing loop.

**Published-room preservation is binding.** A visual grammar correction never overwrites an
existing parent or extended plate. Create `variants/room-visual-cue.png`, publish it as
`<slug>/visual-cue.webp`, and select it as room one; the unchanged parent and extended rooms
remain available behind it in that order through the per-problem room pager.

An additional still uses the same authored spec and prompt blocks, with a camera
and action-instant direction of at most 130 words beyond the base prompt budget.
For v2.4 migration the variant spec may extend one staged DATA group to six verified
items and replace the legacy difficulty colors and climb with §§7–7a. Record the
exact old and new data values and verify the answer remains unchanged. Supply the existing room and every pictured character's
canonical sheet as image references where the model accepts them. The finished image is
reviewed against the spec, original plate, and sheets before it becomes an additional
room; generation alone is not approval.

**Teaching-asset parity.** A cipher card's actual 4:3 crop must show the defining body
proportion, prop, action, or state named by its rule at card size. Its alt text describes
visible evidence, not an intended feature missing from the pixels. This applies to owner,
beacon, modifier, implementation prop, setting, state, tone, rug, danger, and inference
art alike. A present source file and a synchronized manifest prove only availability;
if the crop cannot teach the rule, repair its artwork or withhold that teaching card.

**Sorted circular insertion seam.** In a sorted circular list, an ordinary gap accepts
`prev ≤ x ≤ next`. Only the single maximum-to-minimum seam accepts an out-of-range
value (`x ≥ prev` or `x ≤ next`). A value inside the existing range belongs in an
ordinary gap, even if the seam is visually prominent. If every node has the same
value, a full lap can end at any gap. The pictured candidate, old neighbors, new
neighbors, and circular order must all agree; a drawn seam must actually join the
maximum node to the minimum node.

**Literal-state audit.** Before approving a generated plate, count and read the
physical tiles, lit bits, selected cards, arrows, and intermediate containers as well
as the written explanation. They must describe the same input, transition, boundary
convention, and output. Reject a correct caption paired with contradictory props.
For seeded-random examples, show equal eligible choices and same-seed replay without
claiming a particular seed maps to a pictured value unless that mapping was checked
against the implementation.

---

## 13. QA Checklist — a room ships only if all pass

- [ ] **Glance test:** technique nameable in ≤3 s from the anchor alone — the owner or the
      beacon's shape, never the performer's identity.
- [ ] **Inference test:** a reviewer who knows the technique can **name the implementation
      idea from the picture alone** and write the code — every cue maps to one idea (§1.7),
  nothing in frame claims a second meaning.
- [ ] **Event-effect test (§1.8, new/revised rooms):** each depicted event's side effect,
  when supported by the designated reference or worked trace, is visible as its actual
  resulting state. The spec records the event, evidence, and effect; it uses an empty
  `event_effects` array when none is useful. A wrong/omitted-move result is visibly
  separate from the correct reference output. No invented opposite outcome, forced
  helped/harmed pair, generic face, hidden causal step, label, extra technique, or
  crowded prop substitutes for proof. Target, full input, answer/index base, anchor,
  oddity, face roles, walkability, and density remain legible.
- [ ] **Inference-cue law (§3.7):** zero or one cue per room, recorded against a supporting
  reference operation or supplied trace, with every observation-to-consequence step
  visible and at most two steps. The nearest alternative is rejected by concrete visible
  evidence. Aged-wait shows the same person and same unfinished work at two ages, never
  a duration number or Big-O claim; its photograph is unframed and unstrung. Cache-carrier
  shows an exact matching request and a completed saved answer; a generic load fails.
  Shared-result shows matching overlapping requests and one unfinished job. Lazy-work
  shows the request initiating first work, not sleepiness. Shared-handle shows one
  continuous mutable object. Undo-checkpoint shows a retained prior state and its actual
  restoration, not location alone. The expanded relationships obey the same visible-proof
  test: stale-answer proves former fit and current mismatch; circular-wait shows both
  holds and both waits; producer-backpressure shows full capacity and retained next work;
  idempotent-press preserves one already-complete result; independent-copy shows a real
  separation; consumed-token shows spent permission and the failed whole-token requirement;
  pigeonhole-overflow makes every item and exclusive slot countable; signature-collision
  pairs equal signatures with unequal underlying keys; local-recompute preserves only
  reference-proven unaffected results; dangling-handle loses its live target; saturated-bound
  visibly reaches its stop; partial-batch retains the remainder; overlap-correction shows
  the shared region; conserved-transfer balances equal loss and gain; all-results-join
  waits for distinct required outputs; exclusive-access has one holder and a releasable
  resource; order-matters controls input while changing sequence; fallback-tool switches
  after an eligible failure; deadline-stop actually halts unfinished work; propagation-lag
  shows the same update still in transit to an old replica. All participants, data and new furniture are counted;
  no fired owner/beacon, danger, oddity or required witness is displaced.
- [ ] **Inference-card test (§3.7):** every enabled cue has all contract fields, its own
  4:3 asset, visual question and hint, revealed inference, and a near-miss explanation
  tied to missing evidence. Reveal follows an attempt. At card size, in grayscale and
  without names or labels, the defining relationship remains visible; image, question,
  answer and source contract refer to the same props and states. A standalone study card
  is never counted as a validated problem room. Each cue has exactly the 15 required
  source fields, a stable unique id, one or two deductions, a visual guard of at most
  25 words, and a technically bounded code consequence. The generated cipher, quiz, selector, prompt, metadata and visible image
  agree; a populated field or existing image file alone does not prove correctness.
- [ ] **Technical-claim test:** a still depicts a supported example, not an unproved
      universal guarantee. Check lifetime, dependency, capacity, cancellation, failure,
      ordering and concurrency assumptions against the designated reference; preserve
      partial-failure policy and exact numeric domains in the revealed explanation.
- [ ] **Physical-proof test:** mechanisms actually transmit the force or state they
      claim. No impossible timer weight change, hidden extra hand, invisible request,
      detached shared material or label fills a missing causal step; only the room's
      declared oddity may deliberately violate physics.
- [ ] **Walk test:** you can narrate entering and crossing the room; door → anchor →
      data → oddity path exists.
- [ ] **Depth law (§9):** creation and every update retain a clear foreground,
      middle ground, far plane, and physically traversable route; structure recedes
      in consistent perspective, openings have thickness and destinations, and
      neither a flat backdrop nor the trap recess supplies the room's only depth.
- [ ] **Scene-texture test (§9):** at least five distinct small details are visible
      on varied surfaces or people, with at least one near an existing important
      spot; they stay subordinate, hide no
      evidence, change no example or working pose, and obey the cast and density
      budgets; any injury leaves identity, gaze, and state legible. A wall
      picture is physically on an interior wall and echoes the existing action
      without turning the room into a painting or becoming another diagram. A small
      black-hole recess appears only in a known empty array cell whose rim and empty
      interior remain legible (§6).
- [ ] **Freeze test:** a stranger to the cast can say what happens next in the frame.
- [ ] **Array-dimension test (§3.4):** in Arrays and Dynamic Programming, compare
      the designated Go solution with the room. A 2-D array has one full-size twin
      of the performer on the other axis; a 3-D array has three full-size clones
      along its axes. Do not count independent 1-D arrays or tuple-key maps; check
      identical costume and technique silhouette, full-size scale and clear data.
- [ ] **Memo-head test (§3.2):** every top-down memoization performer has a visibly
      wider cranium and taller crown-to-chin head, not just larger hair. The small
      body remains visible and the head dominates at a 200 px thumbnail; any
      dimension twin shares those exact proportions.
- [ ] **Phase test:** multi-step solutions read in depth order, door to light.
- [ ] **Face test:** every visible face holds one canonical §8a recipe matching its
      role; no neutral faces (Mr. Null excepted — he has none; board portraits ≤4,
      closed-mouth calm, none a neighbor's star); exactly one reaction face aimed at the
      oddity — or an exemption named in notes **with the element count, and the count at
      cap**; the reaction is undescribable without naming the oddity; no banned gestures;
      the emotion-bleed contrast line is in the prompt whenever a reaction face or more
      than one distinct state face is present, and it names every other character's mouth
      state explicitly; no cue smaller than a head-tilt carries a reading alone.
- [ ] **Expression-scale test (§8a):** at the published thumbnail, head direction and
      body lean identify the reaction's cause; at normal room size, its brow, lids, and
      mouth remain legible as the assigned recipe rather than a generic smile.
- [ ] **State-face law (§8a):** every algorithm event in frame — success, failure,
      comparison, invalidity, yielding, remembering, waiting, taking-the-best-now,
      keeping-only-the-top, cut before entering, been-here-before — is carried by a body
      and face in its mechanical recipe; every performer's prompt line carries their
      beacon's §8a(a) tell; state faces on support carriers never double as the reaction;
      a §8a state beacon's face (`big-head`, `rolled-sheet`, `greedy-grab`, `shelf-rank`,
      `sad-return`, `minion-basket`, `barrier`, `looping-footprints`, `two-walkers`,
      `shortest-rope`, `too-hot-too-cold`, `split-staircase`, `taller-arrival`,
      `shuffled-deck`, the `null-doorway` performer) is never replaced by a reaction (§8a
      rule 1 exception); Mr. Null wears nothing; canonical people-as-data retain their
      exact identities and carry posture state only; a Sorting lineup is shortest at
      screen-right with heights increasing toward screen-left.
- [ ] **Tone test:** one register at a stated intensity, suited to the algorithm's
      turn; register-sharing course neighbors differ in intensity or light-shape; in
      theatrical registers the most arousing element IS the anchor's action + oddity;
      never "neutral documentary."
- [ ] **Mute test:** cover every glyph — the idea survives.
- [ ] **Script test:** swap every letter for an abstract symbol — the idea survives.
- [ ] **Grayscale test:** print it gray — the idea, the difficulty (stripes), AND the
      complexity (the hazard's physical signature) survive; every beacon still reads.
- [ ] **Mirror test:** flip it horizontally — the algorithm and every inference remain
      correct. The Sorting collection's required shortest-at-screen-right, rising-left
      lineup is the explicit exception: after mirroring, restage that lineup to restore
      its prescribed screen direction before the image may ship.
- [ ] **Profile test:** every recipe still reads with the face in profile (§9).
- [ ] **Passport test:** every object nameable by a 10-year-old on any continent.
- [ ] **Ownership law (§3):** no human owns a technique — no spec, caption, or prompt ties
      a technique to a human or reads a human's presence as a cue; every fired owner
      (Badger, Gigabyte, Buffer, Mr. Null) is present with their exact props, none
      off-technique; GIGABYTE ⇒ BFS and BADGER ⇒ DFS hold; two Buffers mean two strings
      compared; Buffer is never the slow pointer, never a walker, never the witness.
- [ ] **Null law (§3.1, §3.5):** at most one Mr. Null, standing still in an _open_ doorway
      on the row, column, or diagonal of the choice under consideration — a positional
      check; no emotion, no motion; never the anchor, never the witness; never touching the
      anchor or any character; counted in the density budget; the human at the candidate
      carries the recoil (a support performer when the anchor is the sad return), and Null
      and the sad return never share a sightline; the candidate, doorway and Null lie on
      one drained-tile line running away from the camera; he is the only static-textured
      thing in the room (§9); absent unless invalidity is part of the idea.
- [ ] **Beacon law (§3.2, §3.3):** one beacon per technique; each beacon's stable meaning
      is the one the lexicon states; props never mixed — no second beacon's props anywhere
      in frame except as a separate, complete support beacon; a performed beacon has a
      named performer, a furniture beacon stands built-in; **every confusable pair's guard
      holds in frame** (the §3.2 / §3.3 guard column); the two-pointer selector is named in
      notes; a basket in frame is always a returned or collected value; a heap shows size
      order and a re-ranking, a stack a plain tower and no order; proportion beacons carry
      their contrast line; every helper step uses its natural modifier cue, staged on the
      data, subordinate to the anchor, never drawn as if it were the technique.
- [ ] **Two-pass exception (§3.3):** `prefix-suffix-pass` anchors only a complete
      prefix-then-suffix solution, with current and finished vessels plus the output row
      visibly distinct; otherwise `two-end-vessels` remains a subordinate prop.
- [ ] **Implementation-props law (§5):** a prop carries one code idea; the same object never
      carries two meanings across rooms (the §3.5 prop reservations hold — lids, peg, ring,
      cord, rope, arrowheads, box, chip, skirting, vessels); props never become a second
      focal action — helper staging is handless and the anchor's hands carry the one verb;
      emptiness is the bare slot (§6); a nested structure sits within the anchor's reach
      with one tying object and is counted (§5 nesting rule).
- [ ] **Cast law (§3.4, §4):** anchor per §4 (design-course rooms anchor on the open
      machine, §4.4; zero-rule rooms on the magnifying glass, §4.3); humans cast by
      variety, fit, and emotion and listed in `cast:`; **the beacon → performer history
      is checked — no human performs a given beacon in more than 40% of its rooms, in two
      of any three consecutive hallway rooms that use it, or more than three times per
      wing**; a beacon-free human is a reacting `witness:`, a fully evidenced §3.7
      participant, or is cut; no character is
      placed on the entry wall; `[CAST:]` blocks are look only; no hallway neighbor stars
      the same human or the same depth-scale body; Ben is never empty-handed and never on
      a two-handed beacon; Link's chains in hand only in list rooms; minions are ≤3
      smaller copies of the chosen main human, one generation, only one showing its face;
      caps per §1.6, including the fired-rule overflow allowance.
- [ ] **Canon law (§3.6, §12):** every `[OWNER]` / `[CAST]` / `[BEACON]` block begins with
      its §3.6 text unedited; where reference sheets are used, every owner and human is
      recognizable beside their sheet at thumbnail; `aged-wait` may change only the
      named human's age cues while retaining the §3.7 identity and comparison proof.
- [ ] **Depth-scale law:** every tree or trie room stages one adult-frame human body as the
      unit of measure — full height on a landing (or at the drawer wall), boot on the first
      step of one flight, palm on that landing's rail, a flight above and a flight below
      (the drawer wall a body-height above the raised hand) — any adult-frame human, H the
      default only where no neighbor stars him; in a `split-staircase` room the performer at
      full height on the landing satisfies it; a tree or trie room without a body against
      it fails.
- [ ] **People-as-data law (§6, §9):** a height lineup is 2–3 distinct canonical humans
      chosen from Tya, Dex, Ness and H, one DATA group, exact face, hair, costume,
      accessories and palette, posture state only, nameable as "canonical people by
      height" at thumbnail; no anonymous stand-in, grey mannequin, duplicate identity or
      invented character; the prompt carries the lineup identity-and-posture line.
- [ ] **Monotonic direction law (§3.2):** the arrival body and yielding lineup encode
      the actual pop predicate: `taller-arrival` for smaller values yielding to a
      greater newcomer, `shorter-arrival` for taller histogram bars yielding to a
      smaller newcomer. Recompute the resulting boundary from the staged heights.
- [ ] **Gear law (§3a):** wherever recursion shows, ≥2 cogs are visible and meshed inside
      a real working machine, each level visibly smaller (≤3 deep), a wheel driving one or
      two smaller wheels — the count is the number of recursive calls — the innermost
      stamped `1`, and exactly one turn direction — call or return, not both; never on a bench,
      never touched.
- [ ] **One-verb test:** exactly one action; co-anchors share it.
- [ ] **Literal-data test (§6):** every visible numeral, letter tile, count, data position,
      and target is justified by the authored example or spec; no invented value or loose
      labelled prop creates a false solution. A value that must be legible is checked at
      the published crop size, not only in the full-size draft.
- [ ] **Derived-result test (§6):** recompute the answer from every visible input after
      the final image edit; ranked order, counted piles, cutoff boundary, and selected
      output all agree with the same worked example and its boundary convention.
- [ ] **Impossible-state test (§6):** each visible failure or unreachable state follows
      from the same staged input; check that no displayed coin, edge, letter, or bound
      makes the supposed failure possible.
- [ ] **Boundary-search test (§6):** trial and key imply the shown discarded side;
      lower/upper gates and returned candidate agree with the worked input, and
      original indices survive any sort.
- [ ] **Stable-input test (§6):** the oddity does not change fixed input count, value,
      order, or labels; transient echoes and output objects cannot be mistaken for
      extra input.
- [ ] **Rug law:** exactly one neutral rug; its 1/2/3 border stripes agree with
      catalog Easy/Medium/Hard; one complete stripe band reads at published size.
      Its color never encodes difficulty.
- [ ] **Oddity law:** exactly one; it encodes the _turn_, not the technique, and touches
      the anchor's action; never a blocked opening, never a modifier's own cue; an event
      (not architecture alone) whenever the anchor is a state beacon; Mr. Null is not it.
- [ ] **Analogy law (§5a):** if a mandated analogy claims a technique in this solution,
      its figure is the setting, its bindings are used verbatim, no rival analogy appears,
      and the canonical phrasing rides along in the notes and prompt — topological sort
      means the bicycle, built ground up from the wheel.
- [ ] **Danger law (§7a):** a new room has exactly one environmental signature matching
      the reference solution's verified exact bound, variables, scope and assumptions; expected
      or amortized time is never presented as worst-case. Its severity and shape read
      in grayscale without overtaking the anchor, changing the data, or adding a second
      primary light. A reviewed legacy-room update may instead show one modest wall
      climb with its verified bound recorded, without an environmental runtime cue.
- [ ] **Light law (§3b):** exactly one primary source — door-side, raking from beside and
      above the doorway, unless the deep-source exception is invoked (quiet suspense /
      hushed wonder, named in the spec); deep focus, nothing meaning-bearing soft; no
      technique encodes in light (state-marker glows, the junction's corridor lamps, and
      the oddity's impossibilities exempt).
- [ ] **Route test (§5b):** the room has a frozen `locus`, names its `from` / `to`, and its
      hallway neighbors differ architecturally, in register-or-intensity, in starring
      human, in reaction family, and in beacon `variant:` where the anchor repeats.
- [ ] **Probe test (§15):** all four recall questions have answers from the picture alone —
      including "what does the impossible thing mean?"
- [ ] **Thumbnail test:** at ~200px the anchor's stated thumbnail tell (§3.2 class S, P, or
      D) is the first thing nameable, and the setting is nameable.
- [ ] **Trap law (§8b):** at most one boarded door, in the flanking wall beside the entry
      at the frame's near edge, dust-colored and still, counted in the density budget, and
      absent unless the trap is canonical; never on Mr. Null's wall. Its leaf is ajar,
      recognizable horned, pointed-eared Destiny peeks from behind it at published size,
      and one dim recessed physical clue makes the
      problem's named wrong turn inferable without text.
- [ ] **Two-cue test (sibling + corpus):** against each hallway neighbor the room differs
      in at least 3 of {anchor beacon/owner, beacon variant, setting architecture, starring
      human, reaction family, oddity class}; against every corpus room sharing its anchor
      it differs in at least 2 of {setting architecture, oddity, starring human} and never
      shares an oddity; the spec's `distinct_from:` lists the neighbors and the axes that
      differ, and a validator checks the counts.
- [ ] **Density:** ≤7 salient elements by the §1.6 count (8 only under the §4 fired-rule
      overflow, with the 4th body small at the edge); the count is written in notes
      whenever an exemption is named.
- [ ] **Additional-still test (§9):** when this plate supplements an existing room, the
      original remains available; the new still is visibly distinct at thumbnail size
      while preserving every binding cue and the single action. Compare both plates and
      canonical character sheets side by side, run the literal-data and density tests on
      the new plate, and record explicit visual and semantic approval before publishing.
- [ ] **Reference-continuity test (§12):** the spec preserves algorithm and values, the
      character sheets preserve cast identity, and the prior plates preserve the setting;
      no error in an older plate is copied into the new still.
- [ ] **Teaching-asset parity (§12):** each published cipher crop visibly demonstrates
      its rule at card size, including required body ratios and exact props; its alt text
      names what the crop actually shows. Source presence and generated-file sync alone
      never count as semantic validation.
- [ ] **Study integration (when a plate is wired into an app):** annotation hotspots land
      on the visible objects they name; the decode uses this plate's actual input,
      target, result, index base, and event state; code cues and jumps match the
      designated solution. Test annotations on/off and decode for every added and
      existing plate. A generated image or copied file alone is not an approved room.

---

## 14. Roster Notes, Open Slots & Owner Decisions

**The v2.0 roster (2026-08-19)** — the ownership inversion:

- **Owners (4, non-human):** **Badger** → DFS (Badger inside a maze = DFS with recursive
  backtracking; prefix-sum mode retired — prefix accumulation is a §3.3 modifier).
  **Gigabyte** → BFS (ground ripples; distance layers; multi-source wavefronts; BFS
  hand-offs; Gigabyte + maze = BFS; heap mode retired — the heap is furniture worked by
  `shelf-rank`). **Buffer** → strings (tiles; the pattern rail kept as his with the same
  meaning; two Buffers = compare two strings, opposite ends = palindrome; slow-pointer and
  witness bans kept). **Mr. Null** → invalidity (the doorway on the attack line; a marker,
  never an anchor).
- **Beacons (owner-free, §3.2):** fourteen of the user's fifteen rows — big head, long
  reaching arms, height lineup, taller arrival, minions, laughing minion with a basket, one
  real sliding window, two real sliding windows, too hot / too cold, split staircase, gear
  nest, shuffled deck, hotel booking board, sad empty-handed return — (the fifteenth, Mr.
  Null through a doorway, is the owner's marker, §3.1) plus the conversions of the
  remaining v1.x verbs, human and retired-character alike: greedy grab, rolled sheet,
  barrier, family table, shortest rope, re-link, tile march, looping footprints, two
  walkers, lamp at the junction, shelf rank, chalk pair, byte switches, magnifying glass,
  open machine. Each carries a confusable-with guard and a thumbnail class. The comparator
  is the sorting modifier keyed by a visible rule.
- **Modifiers (§3.3):** sorting, frequency counting, visited or seen, partitioning,
  reversal, running total or prefix accumulation, duplicate detection.
- **The free cast (9 humans, §3.4):** Prof. Quest, H, Ness, Tya, Leo, Ben, Link, Bruno,
  Dex — canonical looks frozen, emotional home ranges and physical fit recorded, no
  technique bound to any of them. Casting by emotion, physical fit, and variety; adjacent
  rooms never star the same human. Relics for classic named algorithms (Euclid: a pair of
  worn measuring rods, the shorter laid against the longer) stay a pedestal detail under
  the magnifying glass — owner-free, like the glass.

**Legacy mapping — how the old per-human verbs were converted**, so an author reading a
v1.x spec can map it: H's discard cloth (the halving shroud) → `too-hot-too-cold` (the
narrowing place) and `split-staircase`; H's height mode → the depth-scale staging rule (§5); Tya's window →
`sliding-window`; Tya's converging frame → `long-arms` / `two-windows`; Tya's ramp → the
sorting modifier; Leo's notebook → `big-head` with the table as DATA; Leo's clipboard →
`rolled-sheet`; Ben's graded tray → `greedy-grab`; Ben's re-graded tray → the sorting
modifier keyed by a rule; Ness's thread → Badger + maze and `sad-return`; Ness's shears →
`barrier`; Link's chains → `re-link`; Link's plumb line and the calendar wall →
`booking-board`; Bruno's tables → `family-table`; Bruno's ropes → `shortest-rope`; Dex's
chalk → `chalk-pair`; Dex's jar → `shuffled-deck`; Quest's magnifying glass →
`magnifying-glass`; Quest's torn map → `minions` / `minion-basket`; Quest's open machine →
`open-machine`; Badger's ore carts → the running-total modifier; Gigabyte's trophy-shelf
eating → `shelf-rank`; the v1.x cycle cue → `looping-footprints` (visited set) and
`two-walkers` (Floyd).

**Retired bindings (history; never reintroduced):** every human "owns / anchors" line of
v1.0–v1.11 is converted above or replaced — the calendar wall by the hotel booking board,
the plumb line by the current-day divider, the discard cloth by the narrowing place, the
thread by the maze and the sad return, the torn map by the minions. The mode rule for
multi-owned characters is gone: one beacon per technique per room, props never mixed, a
fired owner/beacon never dropped. The four characters retired in v1.11 stay retired.

**Open slots — techniques with no owner or beacon of their own** (render under the stated
provisional binding):

- **Range queries / segment tree:** breaker panel (§5), structure-star under the
  magnifying glass with the depth-scale human in frame (it is a tree). A dedicated beacon
  is still an owner decision.
- **The explicit stack as load-bearing idea** (iterative DFS with a hand-held stack): the
  plain plate tower as furniture beside Badger (`next-cells-plate-tower`, §5 implementation
  props — checker chips on plates, the top plate seated) — Badger still anchors the walk.
- **Shortest path** is owner-free by design (lantern corridor junction + `lamp-carrier`);
  it is not an open slot.

**Production blocks & debts:**

- **v2.0 regeneration debt — the big one.** Every shipped room whose cue was a
  human-owned verb is now **legacy**: any plate where H's discard cloth, Tya's frame, Leo's
  notebook, Ben's tray, Ness's thread or shears, Link's plumb line, Bruno's tables or
  ropes, Dex's chalk or jar, or Quest's map or glass _carried the technique by identity_
  must be re-specified against §3.2 — the same human may be recast as the performer, but
  the spec must name the beacon, the props must match its exclusive signature, and
  captions, lesson copy, and narration must say the beacon, not the human. Also legacy:
  every heap-loop plate with Gigabyte in heap mode, every prefix-sum plate with Badger's
  carts, every calendar-wall interval room (now the booking board), every monotonic-stack
  plate tower (now the height lineup). Ordering: **owner-MUST violations first** (Gigabyte
  or Badger missing or off-technique; a string room without Buffer; an invalid-placement
  room without Mr. Null), then anchors that read a human as the cue, then settings, then
  faces.
- **Older debts fold in under the same ordering:** the Aug-09 pattern-room plates
  (prefix-sum→Ben, hash-map→Dex, DFS→Quest, binary-search→Leo); topological-sort rooms
  without the bike stand; "Digger" in copy; tree/trie rooms without a body against the
  structure — the **Tries topic scene and intro video cast on Badger**
  (`dataStructureTopicMedia.ts`) is still stale: a trie room anchors on Buffer's tiles in
  the drawers with a depth-scale human at the wall, and the video must be re-shot, not
  relabelled.

**Owner decisions still open** (each is a real fork; the grammar works either way):

1. **A signature sound per room** for the video and narration layer (the lantern's creak,
   the plate crash, the gear tick, the ripple's thud). Free encoding in motion, dead weight
   in stills.
2. **Range queries / segment tree** still has no beacon of its own (above).
3. **Mr. Null's reach beyond placements** — whether a failed constraint that is not
   positional (capacity exceeded, a budget overrun) may also be marked by his doorway, or
   stays with the human's recoil alone. Provisionally, and as §3.1 states: doorway for
   positional checks only (row, column, diagonal, adjacency).
4. **A beacon id registry** in code (`beacon:` values as an enum in the spec validator,
   `performer:` always present, `witness:` optional, the beacon → performer history for
   the §3.4 spread law, `variant:` and `distinct_from:` for the §13 route and two-cue
   tests) — recommended, not yet built.

**Owner assignments — history (v1.3–v1.11):** Digger renamed Badger (v1.3);
heap-as-technique to Gigabyte (v1.3 — retired in v2.0); string matching to Buffer (v1.6 —
kept); the climb picture (v1.7, v1.10 — historical, superseded by §7a in v2.4); four
characters retired (v1.11 — kept).
Every human assignment (v1.5–v1.8) is converted to beacons above.

---

## 15. The Retrieval Loop — where the memory is actually built

Rooms encode; **retrieval** is what turns an illustration into a locus. This was a note in
the appendix through v1.5, which had it exactly backwards: a memory system is its recall
protocol, so it is a numbered section and it is binding on every surface that shows a room.

**The loop is cue → attempt → reveal → repair.** The plate is the _feedback_, never the
prompt. Showing the room before an attempt spends the memory and builds nothing.

**The probe — four questions, in this order** (the spec's `probe` block answers them):

1. **Which room is this problem?** (setting — the structure)
2. **Who or what is in it, doing what?** (anchor — the owner or beacon, and the technique)
3. **What is impossible in it?** (oddity — the turn)
4. **What does the impossible thing mean?** (the turn, back in code — the implementation
   idea)

Questions 1–3 are recall; question 4 is the transfer that makes it worth remembering. A room
that cannot answer all four is not shippable (§13 probe test). Question 2's answer names
the beacon or owner first ("a bottom-heavy boy building upward from the base row"), the
cast human second — the human is a retrieval aid, never the answer.

**The cue ladder.** On a miss, climb one rung at a time — never jump to the plate:

| Rung | Cue given                                                  | What it exercises                                                                          |
| ---- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| 1    | The route: "third door, hashing hallway" (§5b)             | the walk                                                                                   |
| 2    | The setting only: "the key cabinet room"                   | structure recall                                                                           |
| 2b   | The cast: "the room Bruno is in on this hallway"           | locus recall via casting variety (never the technique — the human is a retrieval aid, §15) |
| 3    | The anchor's silhouette — the owner, or the beacon's shape | technique recall                                                                           |
| 4    | The plate                                                  | nothing — this is the reveal                                                               |

**Walk, don't search.** Review sessions follow **route order** down a hallway, not shuffled
slugs: the door you just left is the strongest cue for the next one. Shuffle across wings
only for interleaving once a floor is solid.

**Repair belongs to the room, not the learner.** If a learner recalls the _wrong_ room, that
is a locus collision — two rooms too alike — and it files against the §13 two-cue test
(sibling + corpus). Re-authoring the confusable room is the fix (a different oddity, a different
architecture, a different starring human); drilling the learner harder is not.

**Rehearsal is cheap and physical.** One forced reconstruction beats five views. Where a
surface can afford it, ask for the walk out loud ("you enter, the light is behind you,
what's on the wall?") before showing anything — and ask for the **body**: "what is the
person at the table doing with their hands?" The state recipe is the code; the body is
where the state was stored.

---

**Amendment log:**

- **v2.19 (2026-10-23):** Replaces the v2.18 forced beneficial/harmful pair with
  event-specific effects: show a side effect only when the depicted event and reference
  trace support it. The spec, prompt, and QA now use `event_effects`; the Two Sum sample
  keeps its unsorted input and zero-based answer explicit. The authoring route and study
  integration check make the next-room handoff concrete. Every optional trap door must
  contain a recognizable horned Destiny at published size.

- **v2.18 (2026-10-21):** Requires every new or revised room to show a truthful,
  causally legible beneficial/harmful human consequence pair. The encoder records both
  effects and counterfactual status; prompt assembly and QA keep the pair subordinate to
  one action, the original example, canonical faces, and density limits.

- **v2.17 (2026-10-21):** Adds full-size character copies for real 2-D and 3-D
  arrays in Arrays/DP rooms, tied to array axes and separate from minions. Makes
  the top-down memoization head grow in both width and crown-to-chin height,
  including any dimension twin, with a 200 px silhouette check.

- **v2.16 (2026-10-20):** Distinguishes active sorting from a finished sorted
  prerequisite and greedy commitment. Requires cue quiz questions to test
  distinct consequences, pair near misses, match the visible crop, and preserve
  published question ids when regrouped.

- **v2.15 (2026-10-20):** Requires at least five distinct small scene textures on
  each new or revised room. They may be marks on ground, walls, assets, or people,
  including small injuries, while staying below the algorithm cue and preserving
  face, hand, costume, data, and walkability evidence.

- **v2.14 (2026-10-18):** Requires two small scene textures on each new or revised
  room; permits a carefully bounded recess in a known empty array cell and an
  interior wall picture that echoes existing action while the room stays 3D.
  At least one mark must read boldly at normal preview size without covering the
  teaching cues.

- **v2.13 (2026-10-18):** Adds small, optional scene texture that can draw a second
  look to an existing important spot without obscuring evidence or creating a new cue.

- **v2.12 (2026-10-17):** Defines the in-place heap-sort trophy-shelf exception: one
  connected active heap and sorted tail, parent-child order rather than a total ramp,
  and no separate output collection.

- **v2.11 (2026-10-17):** Reviewed legacy `O(n)` wall pictures may show two or three
  tiny painted minion walkers on the straight stairs when requested. They stay inside
  the picture and do not carry the divide-and-conquer beacon in the room.

- **v2.10 (2026-10-17):** Every new or updated room must show traversable near,
  middle, and far depth. A reviewed legacy-room update may keep its wall-mounted
  runtime climb when specifically requested, with one verified complexity channel.
  The trap QA now checks Destiny and the wrong-turn clue, not only the boarded door.

- **v2.9 (2026-10-17):** The trap-door recess carries a small physical clue from the
  problem's `trap:` field, so the wrong approach can be inferred from the room. A side
  passage may add depth while the target, input, and solution action stay clear.

- **v2.8 (2026-10-17):** Names the fixed trap-door inhabitant Destiny and keeps character
  avatars and name badges out of room plates; the app may render those separately.

- **v2.7 (2026-10-17):** A fixed, small inhabitant appears behind every canonical
  trap door. The boarded leaf stands slightly ajar so he is visibly behind it; the door
  and inhabitant share one peripheral element. The solution, target, and input remain clear.

- **v2.5 (2026-09-20):** adds the 20 approved inference contracts to the existing six,
  with complete visible proof, code consequence, applicability, collision guard, density
  accounting, standalone card prompt and contrastive retrieval fields. Separates caching,
  aliasing, resource contention, cancellation and asynchronous propagation precisely;
  preserves one optional inference per room and the canonical human cast. Audits the
  grammar for hand occupancy, DP direction, prefix boundaries, runtime assumptions,
  difficulty and danger examples, mirror exceptions, and required prompt evidence.

- **v2.4 (2026-09-20):** retires the framed complexity climb for new plates.
  Worst-case time becomes one graded environmental danger signature across the
  walkable room; linear is green living growth and factorial is volcanic ash/lava.
  Difficulty uses neutral rug stripe count only. Six-object variants require a
  verified example extension and legibility at published size. Inference evidence,
  reaction faces and body posture are explicitly bound; the hazard cannot take over
  the algorithm's oddity. Existing v2.3 plates remain legacy until reviewed.

- **v2.3 (2026-09-11):** adds six complete, isolated **inference-cue** contracts (§3.7):
  `aged-wait`, `cache-carrier`, `shared-result`, `lazy-work`, `shared-handle` and
  `undo-checkpoint`. Each supplies visual observation, one/two-step inference, code
  consequence, applicability, collision guard, density cost, standalone prompt and
  contrastive recall fields. Human age change requires the same-person comparison;
  elapsed runtime never substitutes for asymptotic scaling. One uncostumed carrier dog
  may retrieve an exact keyed completed answer and owns no algorithm. Room specs and
  prompts gain an optional inference relationship, with counted participants, existing
  owner/beacon precedence, identity/photograph exceptions and matching QA. The source
  contract, generated learning content, question, prompt and asset must agree.

- **v2.2 (2026-08-27):** **direction is visible in every DP body and every Sorting room.**
  Top-down reduces the body to about 50% canonical scale beneath an exact 3:1 enlarged
  head. Bottom-up reduces face/head and chest to about 50% canonical scale and makes the
  waist-down body exact 3:1, including rolled-state DP. Sorting collection rooms carry a
  canonical people-as-data lineup that reads shortest at right to tallest at left without
  relying on numerals. Published corrections are additive visual-cue rooms selected first;
  existing parent and extended plates remain unchanged and paginated behind them.

- **v2.1 (2026-08-22):** **the DP-direction proportion split.** For a retained solution
  table, top-down memoization keeps the exact 3:1 enlarged-head silhouette; bottom-up
  tabulation of a 1-D array or 2-D table uses its exact opposite — waist-to-sole lower body
  three times waist-to-crown upper part, with a canon-sized head. The two distortions are
  mutually exclusive, and the direction must be stated in every `big-head` room prompt.

- **v2.0 (2026-08-19):** **the ownership inversion.**
  - **§12 budget correction.** The stated `[STYLE]` allowance was ≤60 words while the
    canonical block it mandates is 79; since that block is pasted verbatim and unchanged into
    every prompt, it is now excluded from the per-room count rather than trimmed.
  - **Humans own nothing.** Prof. Quest, H, Ness, Tya, Leo, Ben, Link, Bruno, and Dex
    become a free repertory cast by emotion, physical fit, and variety (§3.4 casting rules,
    including the beacon-free `witness:`; §5b neighbor contract gains "adjacent rooms do
    not star the same human"; defaults are not a tie-break). §4 states it flatly: humans
    never fire.
  - **Only non-humans own techniques** (§3.1): **Badger → DFS** (Badger in a maze = DFS
    with recursive backtracking; prefix-sum mode retired), **Gigabyte → BFS** (ground
    ripples, distance layers, multi-source wavefronts, hand-offs; in a maze the rings flow
    along the corridors; heap mode retired), **Buffer → strings** (tiles and pattern rail;
    two Buffers = compare two strings, opposite ends = palindrome; bans kept), and the new
    **Mr. Null → invalidity** (through a row/column/diagonal doorway; a marker, never an
    anchor, one element, no emotion, the only static-textured thing in the room — §9
    reservation, §13 Null law). The owner table carries "what the student infers"; combos
    and bans move to §3.5.
  - **The beacon lexicon** (§3.2): the user's fifteen archetypes (fourteen owner-free
    beacons and Mr. Null's marker) with stable
    meanings — big head, long reaching arms, height lineup (filed as the lexicon's one data
    cue), taller arrival, minions (≤3 smaller copies, one generation) and the laughing
    minion with a basket, one and two real sliding windows, too hot / too cold in a
    narrowing place, split staircase, gear nest, shuffled deck, hotel booking board, sad
    empty-handed return, and Mr. Null through a doorway (the owner's marker) — each row
    carrying beacon, meaning, what the student infers, a mechanical face/body recipe, and a
    confusable-with guard; every former human verb converted to an owner-free beacon
    (greedy grab, rolled sheet as a big-head sub-cue, barrier, family table, shortest rope,
    re-link, tile march, looping footprints and two walkers, lamp at the junction, shelf
    rank, chalk pair, byte switches, magnifying glass, open machine) or replaced (calendar
    wall → booking board, plumb line → divider, discard cloth → narrowing place, thread →
    maze + sad return, torn map → minions); the two-pointer selector and thumbnail classes;
    §3.6 paste blocks; §14 carries the legacy mapping.
  - **Modifiers** (§3.3): sorting, frequency counting, visited, partitioning, reversal,
    running total, duplicate detection — subordinate by rule (drawn into the data, floor,
    or hands; never a performer of their own; anchoring only when the whole solution), each
    with "how it rides under the anchor"; comparator = sorting keyed by a visible rule.
  - **Emotion as algorithmic state** (§8a): a state-emotion vocabulary indexed by code
    event (success, failure, three comparisons, invalidity, yielding, remembering, waiting,
    taking-the-best-now, cut before entering, been-here-before, held breath); the
    per-character face table replaced by three — the per-beacon index with "the one tell
    the prompt must carry", the owners' fixed faces (Gigabyte hunger-joy), the free humans'
    repertoire; the who-takes-the-reaction rule (a rule-1 reaction replaces the working
    recipe on that body), the state-forward exemption, the canonical-lineup contrast line.
  - **People as data** (§1.6, §6, §9), with the §6 sorted-run clause. New **§1.7
    Inferable**. §2 ANCHOR = owner or beacon, CAST note (witness), MODIFIER and NULL slots.
    §1.3 gains the costume-text and identity-is-not-a-cue rule; §3.5 (combos, pairs, owner
    bans, marker rules) is new; §7a rule 3 exempts the booking board's pinned portraits.
  - **§3a** gears inside any real functioning machine; a human at the works is a watcher,
    never the drive; the machine must be real. **§3b** unchanged in substance, with one
    clarification called out: the lantern corridor junction's own corridor lamps are named
    as a third carve-out (fixtures of the setting, never the key light) — a latent v1.11
    contradiction closed.
  - **§4** ladder by family; the walk-beats-choice / action-beats-moment tiebreak is the
    one place state-beacon precedence lives; Mr. Null is never a candidate.
  - **§5** rows owner-free (split staircase + depth-scale rule, hotel booking board, height
    lineup for monotonic stacks, tile march, new Maze row). **§8** examples rewritten to
    beacons and owners. **§8b** the trap door is never Mr. Null's door.
  - **§10** casting step; schema `anchor: { owner | beacon, performer: <human|none>, action, face }`,
    the co-anchor `pair:` shape, `support:`, optional `witness:`, `cast:`, `modifiers:`,
    `null_marker:`, at `grammar: v2.0`.
  - **§11** twenty-five examples, every one naming an owner or beacon anchor, a cast
    performer, and one aimed reaction (or an at-cap exemption with its count).
  - **§12** `[OWNER:]` / `[BEACON:… performed by …]` / `[CAST:]` (look only) /
    `[WITNESS:]` / `[NULL]` / `[MODIFIERS]` blocks; face ownership stated once; `[TONE]`
    gains the lineup line.
  - **§13** Inference test, Ownership, Null, Beacon (with the modifier rules), State-face,
    People-as-data laws, Profile test, Height law → Depth-scale law.
  - **§14** owners / beacons / free cast / legacy mapping / open slots / beacon-id registry
    decision and the **v2.0 regeneration debt** (every shipped room whose cue was a
    human-owned verb is legacy; owner-MUST violations first). **§15** probe Q2 "Who or what
    is in it, doing what?" and the body question.
  - Unchanged: no-language, universality, density, rug, climb, trap door, house and route,
    retrieval loop. The four characters retired in v1.11 stay retired.
  - **Review round 1 (same day, five lenses — inference, coherence, emotion, production,
    memory):** one prop → one idea across the lexicon (no basket as accumulator, `top-only`
    renamed `shelf-rank` with the stack row de-humanised, the reversal row made a still row,
    `looping-footprints` split from the new `two-walkers`, the deck's three instants, chalk
    reserved, keys-on-hooks and the two switch walls and the two open machines guarded);
    proportion specs and contrast lines for the big head, long arms, minions and the
    lineup (≤6 figures); Badger's decision-tree tunnel for enumeration without failure and
    his maze trench; Mr. Null as a flat cut-out on a drained-tile sightline, positional
    checks only, never sharing a sightline with the sad return; the §3.4 casting order
    (variety → fit → emotion) with the spread law, Ben's one-hand rule, Link's belt chains,
    witness placement, constrained cameos; §5b reaction-family and beacon-variant rotation;
    §8a state beacons defined once (never replaced), exemptions legal only at cap, stills
    and whole-face rules, the five aimed reaction recipes, `Distinct from` in the
    vocabulary, the two-fronts and keeping-only-the-top rows; §9 deep focus, prop scale-up,
    45° raking light; §11 examples repaired and six added (Subsets, Assign Cookies, Reverse
    Linked List, Number of Connected Components, Combination Sum, Linked List Cycle); §12
    budget, fixed block order, pair block, paste blocks; §13 Canon law, two-cue test,
    performer-history check; §15 cue-ladder rung 2b.
  - **Implementation props (same day):** §5 gains the subsection **Implementation props —
    furniture that shows the code's shape** — three tables (per-setting internals,
    cross-setting code-structure props, auxiliary & compound structures) of ordinary
    objects that each carry one line of code (null child, dummy head, saved `next`,
    end-of-word, set / map / counter, a miss, best-so-far, the swap temp, early return,
    `continue`, adjacent pair, batch, bounds, copy-vs-in-place, lazy propagation, the
    explicit stack, the two-stack queue, ring buffer, buckets, prefix row, two heaps, the
    API's controls); §6 gains the emptiness law and values-as-structure-state; §3.3 the
    lid, corkboard, type-case and vessel-family stagings; §3.5 prop reservations; §13 the
    Implementation-props law; §10 the `props:` field and §12 the `[MODIFIERS]` block carry
    the props by id. Versioned amendments: doubly-clipped chains when the spec
    says so (§3.2 `re-link`, §5), a wheel may drive one or two smaller wheels — the count
    is the number of recursive calls (§3a rule 2; drive weights on rope, never chain,
    rule 6), a miniature chain inside the design machine (§3.2 `open-machine`, §5), the
    §5 nesting rule, queue canonical people-as-data under the people-as-data rules, the Stream row
    renamed **Conveyor — the parcel slot**, the stack's lift reserved to the
    stack-as-setting, blocked cells as maze panels. Rejected on review and recorded so no
    author re-derives them: crates for obstacles, lintel arrowheads, light-to-door
    progress, sentinel bins, knob ribbons, a second output rail, graded saucers in a
    tower, a deque rack.
- **v1.11 (2026-08-19):** owner decision — **Lumen, Cogs, Dash, and Bitty leave the cast.**
  Their §3 rows, modes, §8a faces, pairs (Dex + Bitty, Dash + Dex, Dash + Gigabyte), and
  every cross-reference are removed; their techniques return to §14's open slots and render
  character-free as structure-star rooms under the Examiner (§4.3). §3a is now the law of
  the gearworks alone; §3b keeps the single door-side source, the deep-source exception,
  the technique-in-light ban, and the shortest-path light bindings, with no keeper
  character; the §5 Stack, Grid, Recursion, and Weighted-graph rows, the §5a bike guard,
  §5b, §8, §9, §11 (Kth Largest: no support, ambient exemption for the witness), and the
  §13 Light law drop their mentions. Earlier entries below are history and still name them.
- **v1.10 (2026-08-16):** owner decision — **the complexity climb moves off the hillside
  and into a framed picture on the wall**. The v1.7 physical staircase outside a mandatory
  window changed the whole room; rooms return to normal interiors. §7a rewritten (one
  modest plain-framed landscape on a side wall, unlit, never window-like, the only framed
  image in the room; same seven climb shapes); §1.1's mandatory outside opening repealed;
  §2's STAIRS slot renamed **CLIMB**; spec field `stairs:` → `climb:`; `[STAIRS]` →
  `[CLIMB]` in §12; Stairs law → **Climb law** in §13; §8a weather reverts to
  window-optional; §1.6, §6, §10, and the §11 example lines updated to the picture.
- **v1.9 (2026-08-16):** the reconciliation pass — a 6-agent adversarial review of v1.8
  confirmed 30 internal contradictions accumulated across one day of amendments; all fixed.
  The load-bearing ones: **§1.6's density enumeration** now counts the stairs and trap door,
  and states the fired-rule overflow allowance (4th character, 8th element) that §4 had
  quietly created; **the Light Law gained its missing valves** — the deep-source exception
  (quiet suspense / hushed wonder may move the one source off the door side; it is still
  Lumen's light), state-marker glows (lit/flipped tiles, Bitty's lamp pairs) as staging not
  light, and the oddity's freedom to bend light without techniques hiding in it — with §8a,
  §9, and §13 aligned to the same precedence; **the trap door moved to the flanking wall
  beside the entry** (the entry wall is the one wall a doorway camera can never show) and
  gained its missing §2 slot and §12 [TRAP] block; **§13's Mode law un-froze from the v1.3
  roster** and now admits the two sanctioned overlaps; the **Bruno/Lumen "never both in one
  room" ban** was downgraded to a distinctness rule (a fired rule is never dropped);
  first-mode props were pried out of the Quest/Leo/Cogs **face recipes**; and the worked
  examples caught up with three versions of law — **Kth Largest re-anchored from Dash to
  Gigabyte (heap mode)** with a physical oddity (the larger trophies bowing to the
  smallest) and Dash as the pair support, Merge Intervals' weld demoted from key light to
  local glint, Word Search's beam and pools legalized by the named exceptions, stairs lines
  on all six examples, and the §10 spec example's tap-the-lens oddity naming its
  direct-contact reaction. Dijkstra's relic retired in favor of Euclid (shortest-path
  classics are Lumen's). New pair: **Dash + Gigabyte** (streamed heap).
- **v1.8 (2026-08-15):** the second-role pass — every remaining single-role character gained
  a mode adjacent to their own verb, so the whole cast is now multi-owned and six more
  techniques have owners: **Leo → rolled-state DP** (clipboard + bin of torn-out pages),
  **Ben → custom ordering** (the re-graded tray; Tya performs an ordering, Ben chooses what
  it means), **Ness → pruning / branch-and-bound** (shears on an unwalked branch mouth, with
  a second sanctioned overlap in the §3 mode rule), **Link → sweep line** (plumb line down
  the calendar wall — closing that open slot), **Bruno → minimum spanning tree** (shortest
  rope first, one dropped slack rope; ropes = joining cost vs Lumen's corridors =
  travelling cost), **Cogs → the explicit stack** (his gears on a spindle, top-only).
  Ladder updated with mode annotations; only range queries and the sound channel remain
  open in §14.
- **v1.7 (2026-08-15):** **§7a Complexity — the stairs outside the window**: seven run
  shapes from flat garden path (`O(1)`) to a stair that fans at every landing (`O(n!)`),
  chosen over the probe-only option. Shape is the channel, so it survives grayscale with no
  second cue; it is outside, unreachable, never the key light, off the recall path, costs one
  salient element, and must differ in material and scale from a Tree room's own stairs. New
  **STAIRS** slot in §2, mandatory outside opening in §1.1, worst-case complexity added to
  the encoder inputs, `stairs:` in the spec, `[STAIRS]` in §12, Stairs law and a widened
  grayscale test in §13. Two slots closed: **matrix simulation → Bitty** (third mode,
  wind-up key, marching the tiles) and **randomized selection → Dex** (chance mode, the
  lidded jar shaken blind), plus **Dash + Dex** as the reservoir-sampling pair. Only space
  complexity, code, and constraints stay out of the picture (§6).
- **v1.6 (2026-08-15):** the system pass — the doc knew how to build a room and not how to
  build a palace. **New character LUMEN**, who is light: anchors shortest path & weighted
  graphs (§3b Light Law, with the cost/frontier/negative-edge bindings and the new lantern
  corridor setting), and owns the single primary light source every room already required,
  off-frame at zero density cost. **§5b The House & the Route** — wings/floors/doors, frozen
  `locus` addresses, corridors, the neighbor contract. **§15 The Retrieval Loop** promoted
  out of the appendix — cue → attempt → reveal → repair, the four-question probe, the cue
  ladder, walk-don't-search, and repair filed against the room rather than the learner.
  **§8b The Trap Door**, optional and budgeted, for the canonical wrong turn. Two more slots
  closed — **string matching → Buffer** (he could never anchor before) and **converging two
  pointers → Tya** (her window closed from both ends, retiring the bookends). Complexity
  ruled **out** of the picture on purpose (§6) with the staircase alternative left as an
  owner choice; motion-variant and thumbnail rules in §9; `locus` / `route` / `trap` /
  `probe` fields and two encoder steps in §10; five new tests in §13.
- **v1.5 (2026-08-15):** **H extends to trees & tries** — he is the cast's tallest human,
  and the stairwell and the floor-to-ceiling drawer wall need a body to read as deep. He is
  essential in every tree/trie room, gains a **height mode** (no long shelf; boot on the
  bottom step, palm on the top rail or top drawer row) alongside halving mode, and anchors
  tree/trie rooms when no other technique rule fires — so §4.3 no longer sends tries to the
  Examiner. The BST case is the sanctioned prop overlap: the discard cloth on the stairwell,
  because that descent _is_ a halving. §5 Tree and Trie rows, §8a up-gaze note, Height law
  in §13, and a regeneration debt for shipped tree/trie plates (including the Badger-cast
  Tries video).
- **v1.4 (2026-08-15):** **COGS keeps the plural name** (one cog is a part; recursion is a
  cog inside a cog) and gains a canonical look built from **exposed meshing cogs**, with a
  pocket-watch chest hinge onto a smaller identical self. New §3a _The Gear Law_ — cogs
  exposed and meshed, same-shape nesting ≤3 deep, base case stamped `1`, one turn direction
  per frame (call or return), and the gearworks rendering unmanned. New §5 setting row
  **Recursion / call stack → clock-tower gearworks** (room when recursion _is_ the
  structure, gear-wall furniture otherwise). Provisional pose-only face with a gear lock in
  §8a, Gear-law test in §13, and a commission brief on the §14 sheet block — which now
  blocks anchored rooms only.
- **v1.3 (2026-08-15):** owner cast decisions. **Digger renamed Badger** throughout
  (including spec keys). Three open slots closed: **heap-as-technique → Gigabyte**,
  **monotonic stack → Bitty**, **divide & conquer → Prof. Quest** — each as a second (or
  third) mode with its own exclusive prop signature, mode rule in §3 widened past
  dual-owned. **Quest also anchors every design-course problem** (new §4.4, design mode at
  the workshop bench), which retires his "never a technique anchor" status; §4.3 restated
  to draw the furniture-vs-technique line for heaps and stacks. §5 Heap / Stack / Design
  rows and the §4.2 ladder updated; §14 open slots reduced to converging two pointers.
  Grammar version in specs bumps to v1.3.
- **v1.2 (2026-08-15):** added §5a _Mandated Analogies_ with its first binding —
  **topological sort → building a bicycle from the ground up** ("find your wheel first,
  take care of it, then the next level"): bike-stand setting overriding the §5 Graph row,
  the algorithm↔bike binding table, the prose rule (the analogy travels with every mention
  of topological sort, in any medium), and the Dash interference guard. Pointer in §2 and
  §5, setting step in §10, Course Schedule reworked in §11, Analogy law in §13. Grammar
  version in specs bumps to v1.2.
- **v1.1 (2026-08-15):** added §8a _The Emotional Score_ — working faces as technique
  redundancy, per-room emotion carried by the one aimed reaction × oddity binding
  (ambient exemption for scene-borne oddities), mechanical face recipes instead of
  emotion nouns, whole-body acting with the animal-cue pairing rule, the emotion-bleed
  contrast line, and five tone registers with intensity as a second contrast axis,
  theatrical binding, channel priority (key light + air; weather optional), and rug
  protection. TONE slot in §2; `face`/`tone`/`faces` fields in specs; recipe-based
  [CHAR] directions and [TONE] line in §12; Face and Tone tests in §13; scores on all
  §11 examples. Numbered 8a so existing § references stay stable. Refined against a
  two-lens adversarial critique (integration + emotion-quality) before adoption.

_Amendments bump the version header and note the date; renders are traceable to the
grammar version they followed._
