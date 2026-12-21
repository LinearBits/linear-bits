# @linearbits/block-editor

A React block editor in the style of Notion, with a slash menu, drag-and-drop blocks, inline comments, and
JSON or plain-text output.

[Example](#example) · [Block types](#block-types) · [Exports](#exports) · [Host hooks](#host-hooks) ·
[Commands](#commands)

LinearBits uses it for scratch notes and for admin-managed pages. The editor stores a document as a JSON string, so
you can save it anywhere that holds text.

## Install

The package is an npm workspace in this repository and is not published to npm. A workspace package
depends on it with `"@linearbits/block-editor": "*"`. The host provides these peers: `react` and
`react-dom` 18 or 19, `@hello-pangea/dnd`, `@radix-ui/react-dropdown-menu`, `dompurify`, and
`lucide-react`. The exact ranges are in [`package.json`](package.json).

## Example

```tsx
import { useState } from 'react';
import { BlockNotesEditor, blocksJsonFromPlain } from '@linearbits/block-editor';
import '@linearbits/block-editor/BlockEditor.css';

export function Notes() {
  const [value, setValue] = useState(() => blocksJsonFromPlain('Write something'));
  return <BlockNotesEditor value={value} onChange={(json) => setValue(json)} />;
}
```

Type `/` in an empty block to open the menu. To get the text back, call `plainTextFromBlocks(value)`.

### Props

| Prop                       | Purpose                                                        |
| -------------------------- | -------------------------------------------------------------- |
| `value`                    | The document as a JSON string                                  |
| `onChange(json, baseJson)` | Receives each change. Return `false` to refuse it              |
| `readOnly`                 | Shows the document without editing                             |
| `isDark`                   | Uses the dark palette                                          |
| `flushOnBlur`              | Sends pending changes when the editor loses focus              |
| `compact`, `hideStatusBar` | Tighter layout, and no status bar                              |
| `autoFocus`                | Focuses the editor on mount                                    |
| `scope`                    | Also offers blocks registered for that scope                   |
| `allowedTypes`             | Limits the editor to the block types that your storage accepts |

## Block types

- **Text:** paragraph, three heading levels, quote, callout, code, and divider
- **Lists:** bulleted, numbered, checklist, and toggle
- **Media:** image, video, audio, file, and bookmark
- **Structure:** table, columns, accordion, and tabs
- **Technical:** math and Mermaid diagrams
- **Data and controls:** progress, metrics, stats, and button

The complete list is `BLOCK_TYPES` in [`src/constants.ts`](src/constants.ts).

## Exports

| Export                                       | Purpose                                          |
| -------------------------------------------- | ------------------------------------------------ |
| `BlockNotesEditor`                           | The editor. Its ref is a `BlockEditorHandle`     |
| `blocksJsonFromPlain`, `plainTextFromBlocks` | Convert between plain text and the document JSON |
| `setBlockEditorToastPush`                    | Connects the editor's messages to your toasts    |
| `CodeLanguageDetectorContext`                | Suggests a language for pasted code              |
| `@linearbits/block-editor/BlockEditor.css`   | Required styles                                  |

Each source module also has its own path, such as `@linearbits/block-editor/serialize`.

## Host hooks

The editor works without either of these:

- `setBlockEditorToastPush(push)` receives a message and a tone (`info`, `good`, or `bad`) when an embed or
  an upload is rejected. Pass `null` to disconnect it.
- `CodeLanguageDetectorContext` takes a function that guesses the language of pasted code. Without it, the
  editor makes no suggestion.

## Commands

From the repository root:

```bash
npm run typecheck -w @linearbits/block-editor
npm test -w @linearbits/block-editor
npm run build -w @linearbits/block-editor
```

## Boundaries

The package does not save, upload, or fetch anything, and it does not import from the web app. For notes in
the Draft.js format, use [`@linearbits/draft-editor`](../draft-editor/README.md).

## License

[MIT](LICENSE)
