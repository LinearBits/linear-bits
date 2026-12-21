# @linearbits/draft-editor

A rich-text notes editor built on Draft.js, with checklists, links, images, and plain-text conversion.

[Example](#example) · [Props](#props) · [Exports](#exports) · [Dependencies](#dependencies) ·
[Commands](#commands)

LinearBits uses it for notes on the interview board. A document is a string of Draft.js raw JSON. For a
block editor with a slash menu, use [`@linearbits/block-editor`](../block-editor/README.md).

## Example

The package is an npm workspace in this repository and is not published to npm. A workspace package
depends on it with `"@linearbits/draft-editor": "*"` and provides `react`, `react-dom`, and `lucide-react`.

```tsx
import { useState } from 'react';
import { DraftNotesEditor, draftRawFromPlain } from '@linearbits/draft-editor';
import '@linearbits/draft-editor/DraftNotesEditor.css';

export function Notes() {
  const [value, setValue] = useState(() => draftRawFromPlain('Write something'));
  return <DraftNotesEditor value={value} onChange={setValue} placeholder="Notes" />;
}
```

## Props

| Prop                         | Purpose                                                                                            |
| ---------------------------- | -------------------------------------------------------------------------------------------------- |
| `value`, `onChange(rawJson)` | The document as Draft.js raw JSON                                                                  |
| `readOnly`                   | Shows the document without editing                                                                 |
| `variant`                    | `full` (the default) has a toolbar. `inline` is a plain editor for a card, with a small format bar |
| `autoFocus`                  | Focuses on mount, with the caret at the end                                                        |
| `placeholder`                | Text for an empty document                                                                         |
| `onExit`                     | In the `inline` variant, called on Escape, Command+Enter, or Ctrl+Enter                            |
| `formatBarHost`              | Element that holds the format bar in the `inline` variant                                          |

## Exports

| Export                                          | Purpose                                       |
| ----------------------------------------------- | --------------------------------------------- |
| `DraftNotesEditor`                              | The editor                                    |
| `draftRawFromPlain`, `plainTextFromDraftRaw`    | Convert between plain text and raw JSON       |
| `setDraftEditorToastPush`                       | Connects the editor's messages to your toasts |
| `@linearbits/draft-editor/DraftRawView`         | Read-only view of a saved document            |
| `@linearbits/draft-editor/DraftNotesEditor.css` | Required styles                               |

Each source module has its own path, so `@linearbits/draft-editor/serialize` works too.

## Commands

From the repository root:

```bash
npm run typecheck -w @linearbits/draft-editor
npm test -w @linearbits/draft-editor
npm run build -w @linearbits/draft-editor
```

## Dependencies

The package includes its audited Draft.js plugin dependencies so consumers receive patched
`immutable` and `linkify-it` versions without adding application overrides. React and ReactDOM
remain peer dependencies shared with the host. `npm pack` verifies those runtime resolutions
before creating the archive.

For a fresh maintainer checkout, use `npx --yes npm@12.2.3 ci --legacy-peer-deps`, then the local
`node_modules/.bin/npm` CLI. npm 11.17 can loop while resolving bundled overrides. Several upstream
plugins still declare React 18 peer ranges, while this package also verifies React 19 compatibility.
After updating dependencies, verify a packed archive in a clean consumer without overrides.

## License

[MIT](LICENSE)
