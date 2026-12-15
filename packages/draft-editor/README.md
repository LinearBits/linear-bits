# @linearbits/draft-editor

Standalone, MIT-licensed Draft.js notes editor, checklist commands, safe link/image toolbar, and read-only Draft raw renderer (`DraftRawView`).

## Verification

```bash
npm run typecheck
npm test
npm run build
```

The package includes its audited Draft.js plugin dependencies so consumers receive patched
`immutable` and `linkify-it` versions without adding application overrides. React and ReactDOM
remain peer dependencies shared with the host. `npm pack` verifies those runtime resolutions
before creating the archive.

For a fresh maintainer checkout, use `npx --yes npm@12.2.3 ci --legacy-peer-deps`, then the local
`node_modules/.bin/npm` CLI. npm 11.17 can loop while resolving bundled overrides. Several upstream
plugins still declare React 18 peer ranges, while this package also verifies React 19 compatibility.
After updating dependencies, verify a packed archive in a clean consumer without overrides.
