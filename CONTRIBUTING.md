# Contributing to LinearBits

You can contribute code, problems, animations, articles, 3D rooms, documentation and bug reports. This page covers the workflow, the contributor agreement and review.

## Set up

Follow [Standalone contributor setup](docs/DEVELOPMENT.md#standalone-contributor-setup). It starts the web app, the API and a database with one command, `make community-dev`. The [README](README.md#ecosystem) lists the sibling repositories, in case your change belongs in one of them.

## Make a change

1. Reproduce the issue or describe the behavior you want to change.
2. Pick the smallest place to put it. The table below lists folders that are discovered automatically, so you add files without editing shared lists.
3. Follow the [repository conventions](AGENTS.md) and add or update the focused test.
4. Run `npm run contributor:check`. It picks the checks for your changed files; add `-- --plan` to see the list first. You can also run the [focused checks](docs/TESTING.md) yourself, with `npm run check:docs` and `npm run check:oss-proof`.
5. In the pull request, describe the behavior, how you verified it, and any required configuration or migration.

| You are adding | Where it goes | Scaffold |
| --- | --- | --- |
| A module with pages, panels, commands or settings | `web/src/modules/<domain>/<id>/` | `npm --prefix web run new-extension -- <id>` |
| A problem and its animation | `packages/anim-animations/src/<id>/` and a file in `entries/` under `web/src/content/community/` | `npm --prefix web run new-problem -- <id> "<Title>"` |
| An article | `web/content/articles/<series>/{arcs,visuals}/` | See the [authoring guide](web/content/articles/AUTHORING.md) |
| A 3D room | `web/src/surfaces/learning/rooms-studio/rooms/<palace>/<room>/room.tsx` | See [Extending](docs/EXTENDING.md#drop-in-3d-memory-rooms) |
| An API module | `backend/internal/domains/<group>/ext_<name>/` and `backend/internal/app/ext_<name>.go` | `npm run new-backend-module -- <name>` |
| A database change | `backend/db/migrations/` | `npm run new-migration -- <name>` |
| A course | The [linear-courses](https://github.com/LinearBits/linear-courses) repository, built on `@linearbits/sdk` | See [Extending](docs/EXTENDING.md#6-install-and-author-external-packs) |

The [extension guide](docs/EXTENDING.md) explains each path in full. Pull requests that change core files outside these folders are labeled `touches-core` and need maintainer review. Propose SDK additions separately from the extension that uses them.

Use synthetic examples for test fixtures. Keep credentials, account data, and unpublished third-party materials out of issues and pull requests. See [Security](SECURITY.md) for private reporting, the [Code of Conduct](CODE_OF_CONDUCT.md) for community expectations, and [Attributions](ATTRIBUTIONS.md) for third-party notices.

## Contributor agreement

Before your first pull request can merge, you sign the [LinearBits Contributor Assignment Agreement](CLA.md) using the acceptance instructions in the agreement. It assigns the copyright in your contribution to LinearBits and grants you back a license to use your own work. LinearBits may license contributions under source-available, open-source or commercial terms. Check the [application scope](LICENSE-MAP.md#application-code) and identify third-party code and prior grants in your pull request. If you contribute for an employer, make sure you are allowed to sign for it.

If no bot responds, follow the **How to accept** section of [CLA.md](CLA.md) and link to your acceptance comment or arrange a paper signature as described there. Maintainers verify the agreement before merging a contribution.

Check the [license map](LICENSE-MAP.md) before contributing code, content or artwork. Verify rights to every contribution used in a [combined edition](COMMERCIAL-LICENSE.md#combined-editions). An assignment cannot convey rights to someone else’s code.

Mark anything you did not write yourself with its source and license. Do not submit material you do not have the right to contribute.

## Review and merge

Open a focused pull request against `main`. Use a title that will make sense in the commit history. Link the issue, explain the trade-offs and include the checks you ran, their results and any gaps.

- A [code owner](.github/CODEOWNERS) reviews the change. A new change to the diff dismisses stale approvals.
- Resolve review conversations before merging. If an administrator is the only eligible reviewer and wrote the change, they can use the review exception on the pull request and record the reason there.
- Squash the pull request into one commit. GitHub removes the merged branch in this repository. Direct pushes, force pushes and deletion of the default branch are blocked.
- Treat `v*` and `release/*` tags as permanent. Publish a new version to correct a release.

See [Support](SUPPORT.md) for questions, the [code of conduct](CODE_OF_CONDUCT.md) for participation standards and the [security policy](SECURITY.md) for confidential reports.
