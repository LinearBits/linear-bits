# `@linear-anim/animations`

All problem plugins by stable ID and the `manifest.json` catalog.

## Alternate-solution replays

A problem's alternate solutions (`src/imported/alternativeApproaches*.ts`) can each get their own replay tab
beside the reference one. Author a file exporting `{ manifestId, approachId, simulator }`
(`AlternativeSimulator` in `src/imported/simulators/types.ts`): a `record` that walks that method's code over the
primary simulator's example inputs, its `View`, and its Big-O. Where it goes depends on the problem's group:

| Group              | File                                                                 |
| ------------------ | -------------------------------------------------------------------- |
| prep (`prep-*`)    | `src/imported/prepSimulators/alternatives/<slug>--<approachId>.tsx`  |
| imported (`imp-*`) | `src/imported/simulators/alternatives/<problemId>--<approachId>.tsx` |
| curated            | `src/curatedAlternatives/<problemId>--<approachId>.tsx`              |

The replay's id is `<problemId>--<approachId>`; the learn app shows that approach's code rows beside it.

Then, from this directory, list it and rebuild the catalog — `npm run sync:alternatives` — and regenerate the learn
app's plugin metadata (`npm --prefix ../../web run build-plugin-meta`). Map each move to its source line in
the learn app's `animationCodeFocusAuto/` shard for the new id. `src/alternativeReplays.contract.test.ts` checks every file.
