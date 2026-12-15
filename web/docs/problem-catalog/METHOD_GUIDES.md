# Solution method guides

The problem summary, pattern, walkthrough, examples, and headline Big-O describe
the reference method. A solution under `variants/` is a separate algorithm and
can carry its own `methodSummary`, `methodTimeComplexity`, and
`methodSpaceComplexity`. Every selected alternative appears in the shared
problem learning dialog. Authored guide text and complexity appear when
available; reference complexity remains labelled as such.
Type Along and the Structure footer show complexity for the selected solution.
Primary language ports use the problem's reference complexity unless their own
method fields override it; alternatives use only their own method fields and
show unavailable values when those fields are empty.
Reviewed primary-port space overrides live in
[`solutionMethodGuides.mts`](../../scripts/generators/solutionMethodGuides.mts).
The seed applies them only to unchanged source with an empty method field, so
educator edits remain authoritative.
When an alternative is selected, example notes in Run and the full brief are
labelled as part of the reference walkthrough. Inputs and expected outputs
remain valid examples regardless of the selected method.
The animation dialog names the replayed method and marks reference Big-O when
a different code method is selected. If the selected code method has a matching
animation, the dialog opens that replay first; otherwise it opens the reference
replay and keeps the methods clearly labelled.

Each alternative also has a canonical `approachId` and `approachLabel` from
the authored animation catalog. The content seed fills these fields by stable
problem, language, and file identity, so Go, Java, and Python ports of one
method use one name even when their filenames differ. Content Studio can edit
the identity for a custom method; keep the same ID and label across its
language ports. If an edit changes the algorithm itself, give it a new file
identity.

Author these fields in Content Studio's solution editor. Explain the invariant
or decision that distinguishes the method, why it works, and its practical
tradeoff. State complexity for the actual source in that language, including
auxiliary allocations when they matter. Keep translations of the same method
consistent, but inspect each language implementation before reusing the claim.
An empty field means no claim is made; it should never inherit the reference
method's complexity by accident. Without an authored guide, the dialog prompts
comparison with the reference walkthrough and omits method-specific Big-O.

To ship a reviewed default guide for new databases, add it to
[`solutionMethodGuides.mts`](../../scripts/generators/solutionMethodGuides.mts)
under the problem ID and canonical approach ID. Use a language note or
complexity override when an implementation allocates differently, as Python's
slice-based insertion does. Run `npm --prefix web run export-content-sql`
and `npm --prefix web run check-content-sql`. The seed fills only
missing guide fields, leaving Content Studio edits intact.
Go `_test.go` support files are excluded from the solution catalog; they are
not selectable methods in Studio.

When corrected authored solution code must replace an existing imported row,
add an exact old-code digest to `sourceCodeCorrections` in
[`export-content-sql.mts`](../../scripts/generators/export-content-sql.mts).
The generated seed updates only that unedited source version. Verify the
corrected code in each affected language and leave educator-edited rows intact.

When an imported Go variant violates the problem contract, replace it in the
authored alternative catalog with a valid method and set `replacesGoFile` to
the imported filename. This removes the old variant from generated catalogs;
the content seed must also retire persisted rows using exact file and code
digests so edited implementations are preserved. Verify the new method and
retirement in the generated seed and through the content API.

Existing rows can be backfilled through a migration in [backend/db/migrations](../../../backend/db/migrations/). Apply migrations with
[`scripts/migrate-db.sh`](../../../scripts/migrate-db.sh) before serving an API
build that selects these columns. Preserve edited content during backfills by
targeting the exact problem and verified source digest, then filling only
missing guides.
