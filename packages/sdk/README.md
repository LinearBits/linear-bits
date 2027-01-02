# @linearbits/sdk

The single MIT-licensed TypeScript SDK for LinearBits. In-tree platform modules, ERP suites,
add-ons, and course/content packs all build against it.

- **Platform modules**: `defineModule`, `usePlatformHost`, `usePlatformContext`, `host.state`,
  `@linearbits/sdk/ui`, `@linearbits/sdk/testing`.
- **Top-level app pages**: `defineRoute`, one `<id>.route.ts` next to each screen that a build-time
  generator turns into the host's route tables (see the repository's `docs/EXTENDING.md`).
- **Course and content packs** (pack contract `HOST_API_VERSION = 1`): `definePluginPack`,
  `definePlugin`, the curriculum builders, and the course tooling below.

Zero ERP or monorepo-internal dependencies. `@linearbits/design` is needed only for the root,
`./ui`, and `./testing` entry points. `react-router-dom` is needed only for the page kit's
router-bound parts of `./ui` (`HubLink`, `useQueryParam`, `useQueryText`). `@linear-anim/runtime` is
needed only for practice replays (`./course-practice`).

## Entry points

| Import path                              | Purpose                                                                                                                                                                 |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@linearbits/sdk`                        | Platform module contract: `defineModule`, `usePlatformHost`, `usePlatformContext`, entity clients, RBAC helpers, course-study types                                     |
| `@linearbits/sdk/ui`                     | Token-bound UI kit for platform modules (built on `@linearbits/design`)                                                                                                 |
| `@linearbits/sdk/testing`                | Platform module test harness                                                                                                                                            |
| `@linearbits/sdk/addon`                  | Add-on contract                                                                                                                                                         |
| `@linearbits/sdk/plugin`                 | Pack contract: `definePluginPack`, `definePlugin`, problem, variant, and language adapter builders and validators, `HOST_API_VERSION`, curriculum and lesson-book types |
| `@linearbits/sdk/plugin/testing`         | Pack validation helper (`assertValidPluginPack`)                                                                                                                        |
| `@linearbits/sdk/course-authoring`       | Curriculum, topic, checkpoint, and `PackLessonBook` builders                                                                                                            |
| `@linearbits/sdk/course-toolkit`         | Typed workbench schema and validator (`defineCourseToolkit`, `validateCourseToolkit`)                                                                                   |
| `@linearbits/sdk/course-practice`        | Runnable practice lab, replay, and `withCourseLessonStudy` helpers                                                                                                      |
| `@linearbits/sdk/micro-coding-authoring` | Micro-coding drill authoring utilities                                                                                                                                  |
| `@linearbits/sdk/course-pages`           | Standalone course review site and study export builders (`prepareCoursePages`, `prepareCoursePackPages`)                                                                |
| `@linearbits/sdk/course-track-review`    | JSON-track study suite compiler, review site builder, and CLI runner                                                                                                    |
| `@linearbits/sdk/course-practice-checks` | Practice checks for course pack tests                                                                                                                                   |
| `@linearbits/sdk/course-cli`             | Terminal study and audit CLI (`runCourseCli`, `runCoursePackCli`)                                                                                                       |

### Page kit (`@linearbits/sdk/ui`)

The page layout kit the ERP screens are built with: `PageFrame`, `PageSection`, `PagePanel`,
`PageStack`, `PageGrid`, `PageColumns`, `PageToolbar`, `PageEmpty`, `PanelBoundary`, `PopupMenu`,
`ToggleSwitch`, `Segments`, the hub parts (`KpiRow`, `HubLink`, `NoMatches`), and helpers such as
`useScreenPref`, `useQueryParam`, `relativeTime`, and the day and number formatters. The kit reads
the viewer's choices (KPI rows, page descriptions, per-screen view modes) and reports panel crashes
through a `PageKitHost`: pass one with `PageKitProvider`, or install a default with
`setDefaultPageKitHost`. Without one, choices are kept in `localStorage`
(`createLocalPagePrefsStore`) and crashes go to the console. Its class hooks keep their `erp-*`
names; the host's stylesheet draws them.

`DataTableColumn.className` styles the header and body cells of a single column together.
Use it to align controls with their heading, including when the column moves or is hidden.

`course-preview-server`, `course-review-content`, `course-review-site`, `course-study-compiler`, and
`course-study-formatters` expose the lower-level course tooling that the entries above use.

## Module example

A platform module is one folder that default-exports `defineModule(...)`:

```ts
// web/src/modules/learning/reading-log/module.ts
import { NotebookPen } from 'lucide-react';
import { defineModule } from '@linearbits/sdk';

export default defineModule({
  id: 'reading-log',
  suite: 'kernel',
  title: 'Reading log',
  description: 'Keep a list of the papers you read.',
  icon: NotebookPen,
  category: 'Learning',
  order: 500,
  scope: 'both',
  backendModules: [],
  featureFlag: 'ext_reading_log_enabled',
  featureFlags: [
    {
      key: 'ext_reading_log_enabled',
      label: 'Reading log',
      description: 'Show the Reading log module.',
      defaultOn: true,
      group: 'external',
    },
  ],
  pages: [
    {
      path: '',
      title: 'Reading log',
      icon: NotebookPen,
      load: () => import('./HomePage'),
    },
  ],
});
```

Its page reads and saves through the host, and never imports from the app:

```tsx
// web/src/modules/learning/reading-log/HomePage.tsx
import { useState } from 'react';
import { usePlatformHost } from '@linearbits/sdk';
import { Button } from '@linearbits/sdk/ui';

export default function HomePage() {
  const { state } = usePlatformHost();
  const [count, setCount] = useState(() => state.getLocal<number>('count', 0));

  const addPaper = () => {
    state.setLocal('count', count + 1); // kept in this browser, for this account
    setCount(count + 1);
  };

  return <Button onClick={addPaper}>Papers read: {count}</Button>;
}
```

The host serves the page at `/ext/reading-log`, or at `/erp/reading-log` inside an ERP workspace. The folder name must match `id`, and the parent folder must
match `category` in lower case.

`defineModule` throws an error that lists every problem when a definition is invalid. To generate the folder,
run `npm --prefix web run new-extension -- reading-log "Reading log" --category Learning`. In-tree modules are covered in
[Extending LinearBits](../../docs/EXTENDING.md#in-tree-platform-modules).

## Minimal pack example

```ts
import { definePluginPack, defineProblemAnimation } from '@linearbits/sdk/plugin';

export default definePluginPack({
  id: 'study-notes',
  apiVersion: 1,
  version: '0.1.0',
  displayName: 'Study Notes',
  problems: [
    defineProblemAnimation({
      meta: {
        id: 'ext-study-notes-two-sum',
        title: 'Two Sum',
        difficulty: 'Easy',
        tags: ['arrays'],
        summary: 'Find two numbers that add up to a target.',
      },
      load: () => import('./twoSum').then((m) => m.default),
    }),
  ],
});
```

Packs carry `problems`, `variants`, and `languages`. Pages, panels, hooks, and other platform UI are
declared with `defineModule`.

## Commands

From the repository root:

```bash
npm run typecheck:sdk
npm run test:sdk
npm run check:linearbits-sdk-api
npm run build -w @linearbits/sdk
```

The SDK is an npm workspace and is not published to npm.

## API compatibility lock

The public declarations of every entry point are locked in `api/linearbits-sdk.api.d.ts` and
verified with `npm run check:linearbits-sdk-api`. Accept an additive change with
`node scripts/check-linearbits-sdk-api.mjs --update`. A removal or change needs a version bump
(`LINEARBITS_SDK_VERSION` for the platform contract, `HOST_API_VERSION` for the pack contract) and
`--breaking`. See the _Extending LinearBits_ guide (`docs/EXTENDING.md`).

## License

MIT — Copyright (c) 2026 Ahmed Abdelmaaboud and LinearBits Contributors.
