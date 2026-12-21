# LinearBits extensions

Large, optional features that plug into LinearBits through [`@linearbits/sdk`](../packages/sdk/README.md)
and can be turned off without changing the app.

| Extension | What it adds | Address | Default |
| --- | --- | --- | --- |
| [Animation Hub](animation-hub/README.md) | Studio for algorithm animations | `/learn/animation-hub` | On, for admins in a development build |
| [Course Workbench](course-workbench/README.md) | Tools, flashcards, glossary, and cheatsheet from course packs | `/ext/course-workbench` | On |
| [Study Journal](study-journal/README.md) | Saved takeaways for each problem, with a Go API | `/ext/study-journal` | Off |

## How an extension loads

```mermaid
flowchart LR
  Package["extensions/&lt;id&gt;/src/module.ts"] --> Deps["web/package.json dependency"]
  Deps --> Sync["scripts/sync-installed-packs.mjs"]
  Sync --> Registry["Generated registry in the web app"]
  Registry --> App["Pages, commands, panels, and settings"]
  Go["extensions/&lt;id&gt;/backend"] -->|"Go build tag"| API["/api/ext/&lt;id&gt;/ routes"]
```

Each extension is an npm workspace that default-exports `defineModule(...)`. The sync script finds it through
`web/package.json` and writes the registry, so there is no list to edit by hand. The registry is generated and
not in Git.

## Extension or in-tree module?

| Build | When |
| --- | --- |
| A module in `web/src/modules/<domain>/<id>/` | You are adding a feature to this repository. Start here |
| A package in `extensions/` | The feature needs its own tests, build, or Go backend, or should be usable elsewhere |
| A course pack in `linear-courses` | You are adding lessons |

To start a module, run `npm --prefix web run new-extension -- my-tool "My tool"`.
[Extending LinearBits](../docs/EXTENDING.md) covers every option.

## Rules

- Import from `@linearbits/sdk`, `react`, `lucide-react`, and your own folder. Animation Hub also uses the
  animation packages and `@linearbits/shared`.
- Never import from `web/`. Ask the host for what you need with `usePlatformHost()`.
- Put a feature flag on anything that a deployment might want to turn off.

## Commands

From the repository root, for any extension:

```bash
npm run typecheck -w @linearbits/ext-study-journal
npm test -w @linearbits/ext-study-journal
```

`npm run typecheck:packages` and `npm run test:packages` include all three.

## License

AGPL-3.0-or-later. Each package has its own `LICENSE` and `NOTICE`.
