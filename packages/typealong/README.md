# @linearbits/typealong

The engine behind type-along practice: it tracks what a learner types against real code and explains the
code line by line.

[Example](#example) · [How typing works](#how-typing-works) · [Modules](#modules) · [Sound](#sound) ·
[Commands](#commands)

Every function is plain TypeScript with no dependencies and no DOM access. Your app draws the screen and
handles the keyboard and timing.

## Install

The package is an npm workspace in this repository and is not published to npm. A workspace package
depends on it with `"@linearbits/typealong": "*"`.

## Example

```ts
import {
  accuracy,
  applyKey,
  createState,
  explainLine,
  progress,
  sectionize,
} from '@linearbits/typealong';

let state = createState('func add(a, b int) int {\n  return a + b // sum\n}', 'go');
for (const key of 'func') state = applyKey(state, key);
state = applyKey(state, 'x'); // expected "a", so this counts as a mistake

state.mistakes; // 1
accuracy(state); // 0.8
progress(state); // about 0.14

sectionize(state.source).map((section) => section.kind); // ['signature', 'return']
explainLine('return a + b')?.summary;
// 'Hands `a + b` back to whoever called this function and stops here.'
```

`applyKey` returns a new state and never changes the old one, so it works with `useState` or `useReducer`.

## How typing works

- **Whitespace and comments are skipped.** The learner types only printable code. Indentation, line
  breaks, and comments fill in on their own.
- **`(` completes a function name.** Typing `(` partway through a name that a parenthesis follows fills in
  the rest. `jumped` counts the characters it filled.
- **A wrong key does not move the cursor.** It adds to `mistakes` and resets `combo`. `mistakeIndex` records
  the position, which is enough to draw a heatmap.
- **A run can cover part of a file.** Pass a span from `spanForLines` as the third argument of
  `createState`.

## Modules

Import from the package root, or from one module, such as `@linearbits/typealong/typeAlongEngine`.

| Module                  | Main exports                                                                    |
| ----------------------- | ------------------------------------------------------------------------------- |
| `typeAlongEngine`       | `createState`, `applyKey`, `accuracy`, `progress`, `splitUnits`, `spanForLines` |
| `typeAlongSections`     | `sectionize` splits code into labeled parts                                     |
| `typeAlongExplain`      | `explainLine` describes one line in words                                       |
| `typeAlongConcepts`     | `analyzeAlgorithm` names the technique that the code uses                       |
| `typeAlongSyntax`       | `tokenizeLine` returns a syntax type for each character                         |
| `typeAlongComments`     | `buildCommentMask` marks comment characters                                     |
| `typeAlongUnitProgress` | `runProgressTotals`, `runMeaningfulTotals` for a run made of several units      |
| `typeAlongAchievements` | `computeAchievements`                                                           |
| `sound`                 | `createTypeAlongSound`, `NOOP_TYPEALONG_SOUND`                                  |

The explanations come from patterns, not from a parser. Treat them as hints.

## Sound

`createTypeAlongSound(enabled, pack, playTone)` turns typing events into tones. The packs are `mech`,
`chip`, `soft`, and `off`. You supply `playTone`, which receives an object with
`frequency`, `durationMs`, `type`, `peak`, and `delayMs`, so the package works with any audio system.

## Commands

From the repository root:

```bash
npm run typecheck -w @linearbits/typealong
npm test -w @linearbits/typealong
npm run build -w @linearbits/typealong
```

## License

MIT — Copyright (c) 2026 Ahmed Abdelmaaboud and LinearBits Contributors.
