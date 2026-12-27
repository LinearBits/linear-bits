# @linearbits/shared

The contracts and small utilities that LinearBits clients share: API types and calls, billing state,
catalog art URLs, and safe browser storage.

[Example](#example) · [Entry points](#entry-points) · [Shared state](#shared-state) ·
[Commands](#commands) · [Boundaries](#boundaries)

The web app, Linear Jobs, Linear ERP, and the Animation Hub import it, so each API type has one definition. Shared UI components live in [`@linearbits/design`](../design/README.md).

## Install

The package is an npm workspace in this repository and is not published to npm. A workspace package
depends on it with `"@linearbits/shared": "*"`. The peers match
[`@linearbits/design`](../design/README.md#install), plus that package itself.

## Example

```ts
import { csvCell } from '@linearbits/shared/csv';
import { randomId } from '@linearbits/shared/randomId';
import { safeLocal } from '@linearbits/shared/safeStorage';

csvCell('a, b'); // '"a, b"'
csvCell('=SUM(A1:A3)'); // "'=SUM(A1:A3)", so a spreadsheet does not run it

safeLocal.setItem('draft', randomId('note-')); // no error when storage is blocked
```

`safeLocal` and `safeSession` wrap browser storage. When a browser blocks storage, reads return `null` and
writes do nothing.

## Entry points

| Import path                                                        | Contents                                                                                          |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| `@linearbits/shared`                                               | Most of the package from one path, including `createSyncStore`, `sanitizeSvg`, and `setPageSeo`   |
| `./api`                                                            | API client, request helpers, and response types                                                   |
| `./api/guardedFetch`                                               | `createGuardedCaller`, `issueRouteGrant`: makes a call site prove that it checked access          |
| `./api/routeRequirements`                                          | Generated access requirements for each route                                                      |
| `./billing`                                                        | `EntitlementsProvider`, `useUpgrade`, `Paywall`, `QuotaBar`, `PricingGrid`, and checkout calls    |
| `./assets`                                                         | `catalogAssetUrl`, `requireCatalogAssetUrl`, `learnSceneUrl`, and the catalog manifest            |
| `./blocks`                                                         | Page block schema and `PageRenderer` for admin-managed pages                                      |
| `./feedback`                                                       | `FeedbackLauncher`, `FeedbackPrompt`, and page context capture                                    |
| `./errors`                                                         | `LinearError` and its subclasses, `classifyError`, and error codes                                |
| `./scopeCatalog`                                                   | Scopes for access tokens                                                                          |
| `./ui`                                                             | Re-exports of design primitives, and `ProductAppsMenu`                                            |
| `./templates`, `./templates/ui`                                    | Templates with typed variables, their gallery and fill-in form ([guide](src/templates/README.md)) |
| `./csv`, `./escapeRegExp`, `./randomId`, `./safeStorage`, `./void` | Single-purpose helpers                                                                            |

Paths are relative to `@linearbits/shared`. Any other source module has a path too, such as
`@linearbits/shared/zipInspect`. Prefer a narrow path in code that loads on first paint.

### Catalog art

Art files have content hashes in their names, so code refers to a stable logical path:

```ts
import { catalogAssetUrl, requireCatalogAssetUrl } from '@linearbits/shared/assets';
```

`catalogAssetUrl(path)` returns `null` when the manifest has no such file. `requireCatalogAssetUrl(path)`
throws. To publish new art, follow the
[catalog assets guide](../../linear-services/workers/assets-cdn/README.md).

## Shared state

`createSyncStore` keeps a value in memory, saves it through your function, and can follow changes from other
tabs:

```tsx
import { createSyncStore, safeLocal } from '@linearbits/shared';

type Prefs = { compact: boolean };
const KEY = 'example:prefs';

const load = (): Prefs => JSON.parse(safeLocal.getItem(KEY) ?? '{"compact":false}') as Prefs;

export const prefs = createSyncStore<Prefs>(
  load,
  (value) => safeLocal.setItem(KEY, JSON.stringify(value)),
  { storageKey: KEY },
);

export function CompactToggle() {
  const compact = prefs.useSelector((state) => state.compact);
  return (
    <button onClick={() => prefs.update((prev) => ({ ...prev, compact: !prev.compact }))}>
      {compact ? 'Compact' : 'Comfortable'}
    </button>
  );
}
```

`useSelector` renders again only when the selected value changes. Use this for browser preferences. Data
from the API belongs in the web app's
[query layer](../../web/src/platform/api/query/README.md).

## Commands

From the repository root:

```bash
npm run typecheck:shared
npm run test:shared
npm run build -w @linearbits/shared
```

## Boundaries

- The package does not import from an app.
- Files under `src/api/_generated/` come from the Go API. Run `npm --prefix web run build-api-types` instead
  of editing them.
- Access checks here only decide what to show. The API enforces access.

## License

[MIT](LICENSE)
