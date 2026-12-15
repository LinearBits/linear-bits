# Problem plugins

`web/src/plugins/` holds problem-specific behaviour: animations, harnesses and example inputs.

## Animation example inputs

Every animation plugin ships at least two example inputs, and every replay surface (the replay
dialog, the visualize node header, the canvas animation card, and the board `animation` card) offers
them in a dropdown (the first three share `surfaces/learning/panels/visualize/AnimationInputSelect.tsx`; the
board card keeps its shared-`meta` select); picking one re-records the replay from its first step.
`src/plugins/animationInputs.live.test.ts` walks the real plugin groups and fails when an animation
has fewer than two inputs, duplicate or blank labels, an input that does not record, or two inputs
that replay identically.
