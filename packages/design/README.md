# @linearbits/design

The shared React components, accessibility hooks, and style tokens for every LinearBits screen.

[Example](#example) · [Set up styles](#set-up-styles) · [What is inside](#what-is-inside) ·
[Import paths](#import-paths) · [Commands](#commands) · [Boundaries](#boundaries)

Learn, the admin console, Linear Jobs, Linear ERP, and [`@linearbits/sdk`](../sdk/README.md) all build on
this package. The visual rules it follows are in the [design document](../../web/DESIGN.md).

## Install

The package is an npm workspace in this repository and is not published to npm. A workspace package
depends on it with `"@linearbits/design": "*"`. It has no dependencies of its own. The host provides these
peers: `react` and `react-dom` 18.3 or 19, `@radix-ui/react-slot`, `class-variance-authority`, `clsx`,
`dompurify`, `lucide-react`, and `tailwind-merge`.

## Example

A confirmation dialog that traps focus and reports the result:

```tsx
import { useState } from 'react';
import {
  Button,
  DialogFooter,
  DialogHeader,
  DialogSection,
  SectionedDialog,
  useToast,
} from '@linearbits/design';

export function DeletePlan({ onDelete }: { onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const toast = useToast();

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Delete plan
      </Button>
      <SectionedDialog open={open} onClose={() => setOpen(false)} labelledBy="delete-title">
        <DialogHeader id="delete-title" title="Delete this plan?" onClose={() => setOpen(false)} />
        <DialogSection>Your saved answers stay in your account.</DialogSection>
        <DialogFooter>
          <Button
            variant="primary"
            onClick={() => {
              onDelete();
              setOpen(false);
              toast.push('Plan deleted', 'good');
            }}
          >
            Delete
          </Button>
        </DialogFooter>
      </SectionedDialog>
    </>
  );
}
```

`useToast` reads the host's `ToastContext`. Without a provider, `push` does nothing, so a component that
uses it still renders in a test.

## Set up styles

Components use Tailwind classes that map to the host's theme variables, such as `bg-panel2` and
`text-accent`. Standalone apps import `@linearbits/design/components/tailwind-theme.css` after the Tailwind theme. Its base layer supplies compact typography, focus, status ink, and native light or dark controls. Apps still provide the palette. The host has two jobs:

1. Point Tailwind at this package's source, so it generates the classes. The web app does this with
   `@source '../../../packages/design/src'` in
   [`app-utilities.css`](../../web/src/styles/app-utilities.css).
2. Define the theme colors. The web app's themes are in
   [`web/src/styles/`](../../web/src/styles).

`MlBadge`, `ProLockBadge`, and `Tooltip` have their own stylesheets. Import them from
`@linearbits/design/components/ml-badge.css`, `pro-lock-badge.css`, and `tooltip.css`.
For public pages, import `@linearbits/design/components/landing-shell.css` once.
It styles the shell-kit frame, navigation, breadcrumbs, actions and cards using the current theme.

## What is inside

| Area                | Exports                                                                                                            |
| ------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Buttons and forms   | `Button`, `Btn`, `Field`, `TextInput`, `TextArea`, `DataInput`, `ToggleGroup`, `RadioGroupCard`, `FormCard`        |
| Dialogs and panels  | `SectionedDialog`, `SidePanel`, `ConfirmationModal`, `TextConfirmDialog`                                           |
| Status and feedback | `Notice`, `Admonition`, `EmptyState`, `AlertError`, `BannerStack`, `Skeleton`, `useToast`, `Chip`                  |
| Data display        | `Table`, `MetricCard`, `Meter`, `SparklineSvg`, `AuditDiffViewer`, `CodeBlock`, `FilterPopover`, `SortDropdown`    |
| Page layout         | `PageContainer`, `PageSplitSection`, `PageBreadcrumbs`, `WorkspacePageHeader`, `InnerSideMenu`, `SidebarFrame`     |
| Accessibility hooks | `useFocusTrap`, `useBodyScrollLock`, `useAnchoredPopover`, `usePopoverDismiss`, `announce`, `prefersReducedMotion` |
| Helpers             | `cn`, `cx`, `copyToClipboard`, `relativeTime`, `formatShortcutKeys`                                                |
| Tokens              | `nodeText`, `chromeText`, `RADIUS_CTRL`, `RADIUS_SHELL`, `VIZ_EASE`, `TONE_CHIP`, `normalizeUiTone`                |

[`src/index.ts`](src/index.ts) is the complete list.

Two rules save time:

- **Tones.** Components share one tone vocabulary: `default`, `accent`, `good`, `warn`, `bad`, and
  `muted`. Use `normalizeUiTone` on a value from outside your code.
- **Clipboard.** Pass `copyToClipboard` a promise instead of awaiting text first. Safari blocks a clipboard
  write that happens after an `await`.

## Import paths

| Path                                                                                                  | Contents                                                                  |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `@linearbits/design`                                                                                  | Everything                                                                |
| `@linearbits/design/components`                                                                       | A smaller set of common components                                        |
| `@linearbits/design/ui/<Module>`                                                                      | One module, for example `@linearbits/design/ui/Table`                     |
| `@linearbits/design/tokens`, `/easing`, `/nodeScale`, `/canvasMetrics`, `/sidebarMetrics`, `/vizText` | Token modules                                                             |
| `@linearbits/design/components/tokens.css`                                                            | The neutral palette as plain `--lb-*` variables, for tools without themes |

Use a module path in code that loads on first paint.

## Commands

From the repository root:

```bash
npm run typecheck -w @linearbits/design
npm test -w @linearbits/design
npm run build -w @linearbits/design
npm run gen:exports -w @linearbits/design   # after you add or remove a module in src/
```

`check:exports` fails when the `exports` map in `package.json` does not match `src/`.

## Boundaries

- A component here takes data through props. It does not fetch, route, or read an account.
- A component that only one screen uses belongs with that screen. Move it here when a second one needs it.
- Some components adapt Supabase Studio code under Apache-2.0. [ATTRIBUTIONS.md](../../ATTRIBUTIONS.md)
  records them.

## License

MIT — Copyright (c) 2026 Ahmed Abdelmaaboud and LinearBits Contributors.
