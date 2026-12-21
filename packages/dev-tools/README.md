# @linearbits/dev-tools

A floating toolbar for development and staging builds that shows recent telemetry events, feature flags,
and the current scope.

The host app passes in all data. The toolbar reads nothing by itself and renders nothing when `enabled` is
false.

## Install

The package is a private npm workspace. A workspace package depends on it with
`"@linearbits/dev-tools": "*"`. The peers are `react` and `react-dom` 18.3 or 19. It exports TypeScript
source, so it needs no build step.

## Example

```tsx
import { DevToolbar } from '@linearbits/dev-tools';

export function DevTools({ workspace }: { workspace: string }) {
  return (
    <DevToolbar
      enabled={import.meta.env.DEV || import.meta.env.MODE === 'staging'}
      appSuite="learn"
      scopeLabel={workspace}
      flagKeys={['jobs']}
      flagOverrides={{ jobs: true }}
      onToggleFlag={(key, next) => console.info(key, next)}
    />
  );
}
```

Write the `enabled` condition inline, as shown. The bundler can then drop the toolbar from a production
build.

| Prop                        | Purpose                                                                        |
| --------------------------- | ------------------------------------------------------------------------------ |
| `enabled`                   | Whether to render at all                                                       |
| `appSuite`                  | `learn`, `erp`, or `jobs`, shown on the button                                 |
| `scopeLabel`                | Text for the current workspace or account                                      |
| `telemetryEntries`          | Events to list, each with `id`, `ts`, `event`, `status`, and optional `params` |
| `flagKeys`, `flagOverrides` | Flags to list, and the overrides in effect                                     |
| `onToggleFlag(key, next)`   | Called when a flag changes. `null` clears the override                         |

## Commands

From the repository root:

```bash
npm run typecheck -w @linearbits/dev-tools
npm test -w @linearbits/dev-tools
```

## License

[MIT](LICENSE)
