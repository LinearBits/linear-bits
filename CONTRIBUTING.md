# Contributing to LinearBits

Start with [Development](docs/DEVELOPMENT.md#standalone-contributor-setup), read the [extension guide](docs/EXTENDING.md) to add problems, animations, articles, rooms, panels, flags, settings tabs, migrations, or backend modules without central merge conflicts, and use the repository map in the [README](README.md) to find the owning project.

1. Reproduce the issue or describe the behavior you want to change.
2. Build new features as an in-tree extension (`npm --prefix web run new-extension -- <pack-id>`) or standalone `@linearbits/sdk` pack that touches no core files. Otherwise prefer drop-in extension directories (`packages/anim-animations/src/<id>/`, `web/src/content/community/entries/`, `web/content/articles/<series>/{arcs,visuals}/`, `web/src/surfaces/learning/rooms-studio/rooms/<palace>/<room>/room.tsx`, `backend/internal/domains/<group>/ext_<name>/`, `backend/internal/app/ext_<name>.go`), or timestamped migrations (`npm run new-migration -- <name>`), and follow the [repository conventions](AGENTS.md).
3. Run `npm run contributor:check` (or the [focused checks](docs/TESTING.md) plus `npm run check:docs` and `npm run check:oss-proof`) for affected code.
4. In the pull request, describe the behavior, how you verified it, and any required configuration or migration. Pull requests that change core files outside the extension zones are labeled `touches-core` and need maintainer review; propose SDK additions separately from the extension that uses them.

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
