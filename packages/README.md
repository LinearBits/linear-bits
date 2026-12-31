# LinearBits packages

The shared npm workspaces that the web app, the extensions, and the sibling LinearBits repositories build
on.

[Find a package](#find-a-package) · [Use one](#use-one) · [Work on one](#work-on-one) ·
[Rules](#rules) · [Agent instructions](AGENTS.md)

## Find a package

**Build a module, course, or animation**

| Package                                                | Purpose                                                      | License           |
| ------------------------------------------------------ | ------------------------------------------------------------ | ----------------- |
| [`@linearbits/sdk`](sdk/README.md)                     | The contract for platform modules, pages, and course packs   | MIT               |
| [`@linear-anim/runtime`](anim-runtime/README.md)       | Playback, boards, and drawing parts for algorithm animations | MIT               |
| [`@linear-anim/animations`](anim-animations/README.md) | The authored animations and their catalog                    | AGPL-3.0-or-later |

**Build a screen**

| Package                                      | Purpose                                                           | License |
| -------------------------------------------- | ----------------------------------------------------------------- | ------- |
| [`@linearbits/design`](design/README.md)     | Components, accessibility hooks, and style tokens                 | MIT     |
| [`@linearbits/shared`](shared/README.md)     | API types and calls, billing state, catalog art, and safe storage | MIT     |
| [`@linearbits/shell-kit`](shell-kit/README.md) | Runtime, session, site config, chrome, landing frame, admin host | MIT |
| [`@linearbits/realtime`](realtime/README.md) | Rooms, shared state, and chat over WebSocket                      | MIT     |

**Add a learning tool or editor**

| Package                                                                | Purpose                                                 | License           |
| ---------------------------------------------------------------------- | ------------------------------------------------------- | ----------------- |
| [`@linearbits/block-editor`](block-editor/README.md)                   | Block editor with a slash menu and drag and drop        | MIT               |
| [`@linearbits/draft-editor`](draft-editor/README.md)                   | Rich-text notes editor built on Draft.js                | MIT               |
| [`@linearbits/code-puzzle`](code-puzzle/README.md)                     | Splits code into pieces that learners put back in order | MIT               |
| [`@linearbits/typealong`](typealong/README.md)                         | Type-along practice engine                              | MIT               |
| [`@linearbits/rooms-3d`](rooms-3d/README.md)                           | 3D memory rooms                                         | MIT               |
| [`@linearbits/recording-tools`](recording-tools/README.md)             | Drawing and zoom overlay for screen recordings          | AGPL-3.0-or-later |
| [`@linearbits/credentials-contracts`](credentials-contracts/README.md) | Offline credential verifier and a reference contract    | MIT               |

**Check and maintain the code**

| Package                                                | Purpose                                    | License           |
| ------------------------------------------------------ | ------------------------------------------ | ----------------- |
| [`@linearbits/arch-tools`](arch-tools/README.md)       | Architecture checks                        | MIT               |
| [`@linearbits/oxlint-config`](oxlint-config/README.md) | Shared lint rules                          | MIT               |
| [`@linearbits/dev-tools`](dev-tools/README.md)         | Toolbar for development and staging builds | MIT               |
| [`@linearbits/maybe-turbo`](maybe-turbo/README.md)     | Runs a script through Turborepo once       | AGPL-3.0-or-later |

Larger drop-in features live in [`extensions/`](../extensions/README.md). The
[license map](../LICENSE-MAP.md) is authoritative.

## Use one

**Inside this repository**, add the package with the version `"*"` and run `make install` from the root:

```json
{ "dependencies": { "@linearbits/design": "*" } }
```

Most packages compile to `dist/`, and `make install` builds them. After you change one, build it again:

```bash
npm run build -w @linearbits/design
```

**Outside this repository**, only the animation runtime is on npm, under the name
[`@linearbits/runtime`](https://www.npmjs.com/package/@linearbits/runtime). Course packs get the SDK from a
checkout beside theirs.
[Install and author external packs](../docs/EXTENDING.md#6-install-and-author-external-packs) explains how.

## Work on one

From the repository root, for any package except `maybe-turbo`, which has no scripts:

```bash
npm run typecheck -w @linearbits/realtime
npm test -w @linearbits/realtime
```

| Command                                                   | Checks                                              |
| --------------------------------------------------------- | --------------------------------------------------- |
| `npm run typecheck:packages`, `npm run test:packages`     | Most packages at once                               |
| `npm run typecheck:sdk`, `npm run test:sdk`               | The SDK                                             |
| `npm run check:linearbits-sdk-api`                        | The SDK's public types against the locked copy      |
| `npm run typecheck:animations`, `npm run test:animations` | The animation runtime and catalog                   |
| `npm run check:workspace-deps`                            | Dependency versions that must match across packages |

## Rules

- **No app imports.** A package never imports from `web/`, `backend/`, or a sibling suite. The app passes in
  what the package needs.
- **Accurate `sideEffects`.** Set it to `false`, or list only the CSS files, so that bundlers can drop unused
  code.
- **Peers for shared libraries.** React, `lucide-react`, and similar libraries are peer dependencies, so a
  page loads one copy.
- **Locked SDK types.** A change to the SDK's public types follows
  [Stability](../docs/EXTENDING.md#stability).
- **Current exports.** After you add or remove a module in `design/src/`, run
  `npm run gen:exports -w @linearbits/design`.

[Architecture](../docs/ARCHITECTURE.md) and [Modules](../docs/MODULES.md) show how the packages fit into the
product.
