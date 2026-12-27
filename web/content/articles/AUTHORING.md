# Articles Studio: writing and visual story contract

This is the canonical contract for articles at `/learn/articles`. It extends [Memory Room Grammar v3.1 Human Inference](https://github.com/LinearBits/linear-memory-language/blob/main/docs/memory-room-grammar-v3-human-inference.md) (and the base [Memory Room Grammar](https://github.com/LinearBits/linear-memory-language/blob/main/docs/memory-room-grammar.md)) for narrative teaching. Every room must define a first-class `causal_inference` block (Visual Paradox → Constraint Question → Invariant Rule → Code Mapping), declare its `temporal_mode` and `style_mode`, draw from the designated Palace Wing architecture, and use emotionally charged real-life physical representations rendered in the **LinearBits Handcrafted 1:12 Miniature Diorama & Tactile Stop-Motion Aesthetic** (generic "Pixar-style" CGI renders are forbidden). Article art must use the same character canon and inference-first language, while the prose supplies the technical detail and evidence that a silent picture cannot.

## The article is one recoverable argument

Before drafting, write the question a reader should be able to ask later and a one-sentence, appropriately bounded answer. Put them in `article-arcs.json`. Choose the 3–8 main ideas that actually build that answer; each `##` heading is a fixed route stop with its own room. In `article-visuals.json`, choose one lead character, two purposeful supporting characters for the cover, a tangible recurring motif, and the interior stops the cover previews. The lead must act in a strict majority of interior rooms, either as the primary actor or a purposeful supporting actor. Supporting characters may take the active role at individual stops. A new character is justified only by a repeated teaching role and canonical art, not by variety alone.

The route should read like one scene story, not independent illustrations. Each stop receives something from the previous stop—a prop, changed state, unresolved question, or consequence—and hands a reason to continue to the next. The connection text in `article-arcs.json` explains how the stop advances the article's answer. Do not make a second scene for a paragraph that repeats the same idea; split the claim or strengthen the first scene instead. Preserve existing stop numbers as memory addresses when editing.

## Article shape

1. **Opening hook:** a concrete puzzle, contrast, or failure in the reader's world. Show the distinct cover room next to the title and central question. The cover is a visual promise of the route, not a generic category illustration.
2. **Prediction:** ask the reader what the visible action will cause before stating the answer. The image should contain enough evidence to support a plausible inference without captions.
3. **One main idea per stop:** open each `##` section with its memory room. The scene card asks a specific question, then reveals what physically happens, what it means, and how it connects after the reader tries to infer it.
4. **Explanation:** use short paragraphs, concrete examples, and highlighted claims. Explain the mechanism, its boundary, and the evidence. Place a figure only when it adds information that the room cannot carry, such as measured data or a precise comparison.
5. **Bridge:** end a section by naming the consequence or question that drives the next room. A transition should let the reader predict the next action; a generic “next we discuss” line is insufficient.
6. **Return and test:** end with a concise synthesis and a cold-recall prompt that walks the route without showing its art. Source citations stay attached to factual claims. In `### Sources`, use one citation per bullet and link to the primary paper when available; the reader and prerender preserve those links.

Write as a careful teacher: direct verbs, accurate terms, specific examples, and visible uncertainty where evidence is limited. Highlight the central claim without reducing the article to slogans. Distinguish recognition from recall, cue from proof, analogy from mechanism, and experimental findings from general advice. Do not claim the picture proves the science; it is a retrieval cue for the sourced explanation. Keep content and illustrations semantically aligned, including numbers, object counts, direction, and causal order. The title, cover, section headings, scenes, figures, summary, and SEO copy must tell the same story.

## Visual language for article rooms

The [prime rules](https://github.com/LinearBits/linear-memory-language/blob/main/docs/memory-room-grammar.md#1-prime-rules) remain binding: walkable, one idea per glance, no explanatory language inside art, universal objects, action over decoration, calm density, and an inferable relationship. At most three distinct characters and seven salient elements normally fit in a room. The existing cast may be lead, helper, challenger, recipient, or witness; identity and costume do not encode the answer.

Every article has at least one interior room with a **causal pair or trio**: one actor changes a physical object, another actor supplies a constraint, receives the consequence, or tests the result. Record `supportCast` and `interaction` on that room in the scene manifest. Other stops may stay solo when a second actor would merely watch. Their hands, gaze, and body positions should make the relationship legible. Do not add duplicate actors solely to raise the cast count. A “minion” is a small supporting performer of the same action, never an anonymous icon or a second vocabulary; follow the base grammar's count and identity rules when literal matching minions appear.

Keep the article's visual continuity without forcing every stop into one identical room. Repeat the route's motif or a changed state in the next environment: a loose page becomes a fixed hook, then a retrievable key. Architecture, camera direction, color, and cast identity should help the reader recognize the story's progression. Each room still has one primary action; multiple actors contribute to that action rather than creating three competing mini-scenes.

## Main cover scene

The cover is **its own illustrated memory scene**, never a cropped interior stop or a grid of icons. Its lead character is largest and performs the article's central action. One or two smaller, canonically identifiable supporting characters interact with that same action. In a single walkable room, include concrete glimpses of at least two interior stops, while keeping one visual hierarchy and one immediate inference. The cover must be catchy at card size and still physically coherent at full size. Do not combine unrelated props merely to count more topics.

The authored cover storyboard lives in `article-visuals.json`. `lead`, `support`, `focalAction`, `motif`, `glimpses`, `probe`, and `alt` must agree with the finished art and the article arc. Save the selected art under `public/articles/covers/<slug>.webp`; retain image-generation originals outside the authored asset folder. Do not overwrite an approved cover during exploration: generate a new version, compare it, then deliberately replace the selected asset. Existing SVG heroes can remain as source history but are not the article's main memory scene.

## Review and release gate

Articles are written in **Articles admin** (`/admin/articles`).
Article pages are read-only and restricted to the platform owner and delegated admins during
preview; those admins see the **Edit in Studio** link. Public SEO and RSS listings stay empty until
the article release.

The Studio composer edits the whole article as one block-editor document. Type `/` for a block; it
offers only the blocks the reader renders (text, headings, lists, quote, divider, image, code,
toggle, callout and the Article group), so nothing written is dropped on publish. The **Article** group adds a **Memory room** (its cast, setting, art, beat, probe, action, meaning,
connection and interaction are edited inside the block), a **House callout** (tone, title, body and
points), a **Topic simulator** (`:::simulator{id="<simulator-id>" scenario="<scenario-id>" caption="..."}` in Markdown, browsable from the Simulator Stack and sendable to the Ideas Board canvas), and **Sources**. Put one room directly under each `##` section; the route panel beside the
editor lists the rooms in order with their cast, so lead continuity is visible while writing. A room
keeps its stop number once published, and a heading keeps its anchor when reworded. A slug keeps the
title's letters in any script. Changing the slug of a saved article asks first, saves the article at
the new slug (in review until published) and unpublishes the old one, so readers never see a stale copy.

The Studio export tab can load an existing `.md` or `.markdown` file through its picker or drop
target. Review the source in the import field before clicking **Import Markdown into Editor**; this
updates the local composer draft and does not publish assets; Markdown carries prose, house
callouts and sources, and importing it keeps the rooms already authored in the Studio, one under
each `##` heading in route order. Importing over a saved article or unsaved edits asks first, and a
saved article keeps its slug whatever the file's front matter says. In the local development Studio,
choose or drop a cover image, compare the preview with the current cover, and save it. The local
browser prepares WebP, PNG, or JPEG at the scene-image size limit; the local server writes the
verified WebP to `public/articles/covers/<slug>.webp`. If that file already
exists, Studio requires a separate **Replace existing cover** action. Save the article draft after
the cover save succeeds. Commit and release the selected cover through the normal article review
gate; a browser draft alone does not publish it.

For each article, inspect the cover and every room at full size and at shelf/card size. Answer these questions from the pixels, without reading the manifest first:

- Who changes what, and what visible consequence follows?
- What article idea does that action cue? Could it wrongly imply a different claim?
- How does this stop receive something from the previous one and set up the next?
- Does each extra actor make the inference clearer? If not, remove them.
- Are character identities, room scale, source claims, numbers, and object counts consistent?

Then compare art, action, probe, meaning, connection, and source text side by side. Reject an image that is beautiful but semantically wrong. Verify the inference/reveal interaction and the full route in desktop and mobile layouts. Run `npm --prefix web run articles:import`, `npm --prefix web run articles:check`, focused article tests, the SEO asset check, and `npm run check:docs`. A new article slug also goes into `studioBundledArticleSlugs` in `backend/internal/domains/admin/admin/youtube_studio_store.go`, so the studio can publish or hide it; `go test ./internal/domains/admin/admin/ -run TestStudioBundledArticleSlugsMatchTheLearnCatalog` fails until it does. These focused checks establish authored and local-reader integrity; deployment and authenticated persistence require their own evidence when relevant.
