# @linearbits/code-puzzle

Turns a code solution into draggable pieces that a learner puts back in order.

[Example](#example) · [Work with code only](#work-with-code-only) · [Exports](#exports) ·
[Syntax highlighting](#syntax-highlighting) · [Commands](#commands)

The package has two parts. The React part draws the puzzle. The `./code` part is plain TypeScript that
splits a solution into pieces and compares a learner's draft with a reference.

## Install

The package is an npm workspace in this repository and is not published to npm. A workspace package
depends on it with `"@linearbits/code-puzzle": "*"`. The React part needs these peers from the host:
`react` and `react-dom` 18 or 19, `@dnd-kit/core`, `@dnd-kit/utilities`, `lucide-react`, and
[`@linearbits/design`](../design/README.md).

## Example

```tsx
import { ReassemblePane, splitCodeIntoPieces } from '@linearbits/code-puzzle';
import '@linearbits/code-puzzle/reassemble-puzzle.css';

export function Puzzle({ source, onDone }: { source: string; onDone: (mistakes: number) => void }) {
  const pieces = splitCodeIntoPieces(source);
  if (!pieces) return <p>This code cannot be split into pieces.</p>;
  return (
    <ReassemblePane
      pieces={pieces}
      lang="go"
      onComplete={(_placed, mistakes) => onDone(mistakes)}
    />
  );
}
```

To restore a half-finished puzzle, save the values from `onProgress` and pass them back as
`initialPlacedIds`, `initialTrayIds`, and `initialMistakes`. `columns` puts the solution and the tray side
by side.

## Work with code only

```ts
import { joinPieces, matchScore, splitCodeIntoPieces } from '@linearbits/code-puzzle/code';

const pieces = splitCodeIntoPieces(source); // null when the code does not split well
if (pieces) {
  console.log(pieces.map((piece) => piece.role)); // ['function signature', 'loop', ...]
  console.log(matchScore(source, joinPieces(pieces))); // 100 when source has no package or import lines
}
```

`splitCodeIntoPieces` returns at most 6 pieces, and `null` for code under 6 lines. It leaves out package
and import lines, and merges a lone closing brace into a neighboring piece.

## Exports

| Export                                                                        | Purpose                                                 |
| ----------------------------------------------------------------------------- | ------------------------------------------------------- |
| `ReassemblePane`                                                              | The full puzzle: tray, drop zone, hints, and completion |
| `CodeBlueprintPanel`, `CodeBlueprintOverlay`, `CodePieceOverview`             | Views of the assembled solution                         |
| `PuzzlePieceShell`, `DraggableTrayPiece`, `AssembledDropZone`, `usePuzzleFit` | Parts for a custom layout                               |
| `GameHud`, `HudChip`, `ConfettiBurst`, `formatSecs`                           | Score display                                           |
| `HighlightedCode`, `setCodePuzzleHighlighter`                                 | Code rendering                                          |
| `splitCodeIntoPieces`, `resolveCodePieces`, `joinPieces`, `assembleDraft`     | Piece handling (`./code`)                               |
| `alignRecallLines`, `matchScore`, `strictRecallDraft`                         | Draft comparison (`./code`)                             |

`matchScore` returns 0 to 100. `alignRecallLines` reports how each draft line compares and which line comes
next. Every export of `./code` is also available from the package root.

## Syntax highlighting

Pieces show plain text by default. To use your own highlighter, register a component once at startup:

```ts
setCodePuzzleHighlighter(MyHighlighter); // receives { code, lang, wrap, gutter, className }
```

Pass `null` to go back to plain text.

## Commands

From the repository root:

```bash
npm run typecheck -w @linearbits/code-puzzle
npm test -w @linearbits/code-puzzle
npm run build -w @linearbits/code-puzzle
```

## Boundaries

The package does not store progress or load problems. `./code` draws nothing and runs in Node, but it still
imports `lucide-react` for the icon that belongs to each kind of piece.

## License

[MIT](LICENSE)
