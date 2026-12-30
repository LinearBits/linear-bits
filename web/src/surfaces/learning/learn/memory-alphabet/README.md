# Memory Alphabet

`/learn/memory-alphabet` builds a private, personal picture alphabet for digits 0–9 and Latin
letters A–Z. Built-in choices keep their stable IDs; custom names, emoji, and reasons use the
validated versioned encoding in `web/src/lib/memory/memoryAlphabetPersonal.ts`. The same resolver
supplies the editor, word tool, printable alphabet, and ten-question recall practice.

The large-card gallery opens `PegPickerPopover` from a symbol card. Cards start at a 256px target
and fill their available grid column; narrow phones use one column. The picker uses the shared
anchored-popover positioning and focus trap, adapts to a bounded mobile sheet, and restores focus on
dismissal. Studio tabs have their own history entries. The picker closes when the active tab changes
and keeps picture search and personal memory details in one place. Each symbol offers
eight everyday choices, with three additional story pictures per digit; existing IDs and template
assignments remain stable. `PegPlate` owns the shared SVG scene and color system used by the board,
picker, word tool, practice, and print, while canonical story artwork keeps its identity.

Built-in references use physical objects, animals, and places that can occupy a memory-room
location. Abstract references retain their saved IDs as tangible props with matching SVG artwork:
`z-zap` is a zigzag bridge, `i-infinity` a scarf, and `m-moon` a lamp. Imaginary creatures appear as
real toys, costumes, or ornaments. Suggested memory connections include a room location, an imagined
time, and an interaction, stored in the existing hook scene field.

`PegScene` composes every picture as one SVG with an oversized subject, a fixed place, a clock, and
the original Big O City cast. Tya, Leo, Ness, Link, Bruno, and Buffer use unchanged, bundled
character sheets whose hashes match the asset catalog. `pegSceneCastArt.json` owns their figure
bounds; `web/scripts/generators/build-memory-alphabet-character-clips.mjs` traces the connected sheet background
into SVG clipping paths without repainting the characters. Run that script with `--check` to verify
the generated outlines. The Twin Tya picture uses the same canonical Tya figure twice. Scene exports
inline computed colors and embed cropped PNG figures so standalone SVG viewers need neither the app
CSS nor network access; object-only export retains the subject alone.

`MemoryHouseInterior` supplies six furnished rooms with perspective, layered light, contact shadows,
and foreground framing. `memoryHouseModel.ts` assigns the 36 symbols to permanent places in a
two-floor house: entrance hall, kitchen, living room, study, bedroom, and attic. Each room has six
fixed stops, and choosing another picture preserves its address. `MemoryHouseStudio` presents the
cutaway floor plan, room view, a large close-up, and a 36-place guided or concealed recall walk.
Empty choices remain empty; the house derives from existing choices without changing the saved
account schema. The existing custom room editor remains available and its validation reopens it when
a save requires attention.

Every built-in glyph has an authored physical setup: `PegHeartScene` supplies the split-heart
encounter and `pegSceneStories.ts` exhaustively covers the rest of the glyph registry, including all
three story collections. `PegAuthoredScene` renders fifteen physical actions with object-specific
contact tools, transformations, and character reactions. Consequences use smaller copies of the same
focal object; count cues and numeric story collections never gain extra copies. In a house room,
stages omit their individual backdrops and occupy the doorway, shelf, window, room-specific right
fixture, table, or rug. Close-ups retain the surrounding room but hide neighboring encounters.
Personal emoji retain their generic physical interaction and receive the same stable house address.

The gallery holds each scene's complete tableau; `PegObjectStudio` offers setup, impact, and
reaction moments with replay and pause for every built-in picture. Playback stops when the viewer
closes, the document hides, or the object changes; reduced motion disables movement between moments.
Controls follow the page language. The new authored stories use English picture vocabulary and carry
explicit language and direction attributes; Heart retains its four translated narratives. Every
scene uses unique SVG references; export localizes those references and preserves gradient,
clipping, and filter properties. Isolated object exports omit the scene and interaction effects.

The search field shows the match count. Enter opens the first match and Escape clears filters.
The gallery searches all catalog options and personal hooks, filters connection types, resizes
artwork, and can conceal picture names for recall. The picker offers a large SVG viewer with an
object-only view, standalone SVG download, and clipboard export. `PegRoomComposer` combines room,
location, day, time, and action cues into the existing editable hook scene; shuffling changes the
cues without changing a saved connection. `PegRehearsal` plays the word tool's chosen pictures at an
adjustable pace, supports manual navigation and picture-only recall, and pauses when its panel or
document is hidden. These tools share the four page languages and preserve the account document
schema.

Authenticated account settings are the system of record at `profiles.settings.memoryAlphabet`, with
`{ version: 1, choices, hooks }`. Saving is explicit, and the client waits for account hydration
before allowing edits. Failed reads are not treated as empty alphabets; failed writes retain the
current draft for retry. Each save names the server's `settingsRevisions` for the alphabet, story
and room namespaces it read; the settings route refuses a stale one with 409, and the client then
adopts another tab's copy of every namespace this tab left untouched and saves again, stopping with
a prompt only when both tabs changed the same namespace. Requests and local forms are scoped to the
current account generation. Guest edits remain in memory, and the legacy browser choices key is
offered only as an explicit import after sign-in. Clicking Sign in to save may create a temporary,
30-minute session-storage handoff for the OAuth redirect; the authenticated user must import that
draft before saving it to the account.

Templates preserve existing pictures by default and offer undo. Backup import validates the complete
document and every picture against its owning symbol before replacing the draft. Personal alphabet
backup and print controls require sign-in; individual stock SVG exports are available to guests.
Practice uses four distinguishable pictures as its minimum pool, offers a ten-question result, and
can repeat missed symbols while retaining the full pool of distinct distractors. Controls support
English, Spanish, French, and Arabic; Arabic changes the interface direction while the symbol set
remains 0–9 and A–Z.
