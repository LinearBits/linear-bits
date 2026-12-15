# Articles Studio agent contract

Read [AUTHORING.md](AUTHORING.md) before changing article prose, visual storyboards, scenes, covers, generated modules, or reader behavior. This folder is the authored source for Articles Studio. The [Memory Room Grammar](https://github.com/LinearBits/linear-memory-language-oss/blob/main/docs/memory-room-grammar.md) supplies the base visual language; AUTHORING.md adds article-specific story, writing, cover, and verification rules.

For every new or revised article:

1. Write the central question, bounded answer, evidence plan, and ordered scene route before generating art.
2. Author a distinct main cover scene with a dominant recurring lead and supporting actors whose physical actions preview at least two interior stops. Keep the cover a single walkable room and a single focal event.
3. Give every main idea an illustrated room, an inference question, a meaning, and a causal link to the article's larger argument. Carry a visible prop, state, or action across adjacent stops so the article reads as one story.
4. Make the cover lead act in a strict majority of interior rooms. Use two or three characters when their interaction makes the cause, contrast, or handoff clearer. A solo room needs a concrete reason; decorative witnesses and crowded casts fail review.
5. Compare the rendered art with its action, meaning, and source claim at thumbnail and full size. Asset existence or a passing importer is not semantic QA.
6. Update authored source, generated output, reader behavior, SEO, tests, and the article rules together. Run the focused article checks and `npm run check:docs`; use a large repository sweep only when it materially verifies the change.

Do not hand-edit `src/surfaces/learning/article-studio/generated/`, overwrite unrelated authored prose or assets, silently renumber memory stops, or treat a new image as correct merely because it looks polished.
