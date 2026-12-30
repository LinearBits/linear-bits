# @linearbits/ext-study-journal

Study Journal lets a learner save a takeaway and a key invariant for each problem or lesson.

It is the reference example of a full-stack module: a React front end built on
[`@linearbits/sdk`](../../packages/sdk/README.md), and a Go API in [`backend/`](backend/handler.go).

## What it adds

| Extension point | Detail |
| --- | --- |
| Page | `/ext/study-journal`, or `/erp/study-journal` inside an ERP workspace |
| Drawer beside a problem or lesson | `ext-study-journal-studio` |
| Canvas panel | `ext-study-journal-panel` |
| Command and shortcut | **Open Study Journal**, `Alt+Shift+J` |
| Search | Finds saved entries from the command palette |
| Settings, admin, and notifications | A settings tab, an operations view, and a reminder setting |
| Events | Listens for opened and solved problems, and for completed lessons |

Search by words in any order across IDs, takeaways and invariants. Filter entries by language or
missing invariants and sort by verified solves to revisit frequently practiced problems.
Select a day in the seven-day activity strip to see its entries. Open the oldest visible entry
missing an invariant to continue reviewing. The editor checks for unsaved changes before switching.

**Use a template** in the editor adds one of the starter shapes from `src/entryTemplates.ts` under what is
already written. `{{item}}` takes the entry's ID and each `[[blank]]` is there to type over.

## Turn it on

The module is off by default. Its flag is `ext_study_journal_enabled`, which you can change under **Admin →
Platform → Modules**. The API routes also need a server built with the `ext_study_journal` tag. The root
`Dockerfile` and `make backend-build` include it.

## API

| Method and path | Purpose |
| --- | --- |
| `GET /api/ext/study-journal/entries` | List your entries. `?itemId=` returns one item |
| `PUT /api/ext/study-journal/entries/{itemId}` | Create or replace an entry |
| `DELETE /api/ext/study-journal/entries/{itemId}` | Delete an entry |

The body of a `PUT` has `takeaway` (up to 4,000 characters), `invariantNote` (up to 2,000), and `language`. An
account can hold 500 entries. They are stored in `ext_study_journal_entries` and are part of the account's data
export and deletion.

## Layout

| Path | Contents |
| --- | --- |
| `src/module.ts` | The module definition, with every extension point |
| `src/` | Screens, drawer, panel, and settings |
| `backend/` | Go handler, database access, and tests |
| [`ext_study_journal_embedded.go`](../../backend/internal/app/ext_study_journal_embedded.go) | Connects the Go module to the API |

## Verification

```bash
npm run typecheck -w @linearbits/ext-study-journal
npm test -w @linearbits/ext-study-journal
npm run build -w @linearbits/ext-study-journal
GOWORK=off go -C extensions/study-journal/backend test ./...
```

## Package source

The [AGPL-3.0-or-later license](LICENSE) and [attribution notice](NOTICE) accompany the TypeScript in `src/`. To rebuild a standalone tarball, extract it, install its peer dependencies and TypeScript, then run `npx tsc -p tsconfig.build.json` and `node dist/add-import-extensions.mjs dist`. The workspace build uses the same helper from the repository root.
