# Company interview evidence

`web/src/content/companyInterviews.ts` supplies historical company associations for problem
badges and plan card tags. Builds without the generated evidence file omit those tags and retain
the authored company practice plans. A badge requires a supported problem identity match.

Company marks are local, hashed SVG assets rendered by `CompanyAvatar`; compact cards use logos with
accessible names, while detail views keep visible names. The
[asset provenance and licenses](../../../src/components/shared/company-logos/README.md)
record pinned sources and small-size symbol adaptations. No logo service is contacted at runtime.

The research input is a pinned revision of a community dataset. Its source URLs,
retrieval date, checksum, and manually reviewed problem identities live in
`web/scripts/data/company-interviews/`. See [Attributions](../../../../ATTRIBUTIONS.md)
for the distributor's notice and the earlier data source. Direct interview reports
are recorded separately and shown first when available. No interview narrative,
solution, or frequency score is copied into the product.

`build-company-interviews.mts` reviews the complete authoring problem inventory against exact
normalized titles and explicit semantic identity mappings, emits the runtime associations, and
accounts for every unmatched item in `coverage.json`. Local problem numbers are authoring ordinals
and must never be treated as LeetCode numbers; similar algorithms, stock variants, sorted versus
unsorted Two Sum, and binary versus n-ary trees require separate identities.

From the repository root, run `npm --prefix web run research:company-interviews` to
retrieve the pinned public input, `npm --prefix web run build:company-interviews` after an
authored mapping change, and `npm --prefix web run check:company-interviews` for an offline
drift check. The check accepts exports that omit the snapshot, generated evidence, and coverage
report together. Updating the upstream revision is an intentional source change in `sources.json`;
re-review mappings and the resulting coverage diff before shipping it. Focused integrity checks live
in `web/src/content/companyInterviews.test.ts`.
