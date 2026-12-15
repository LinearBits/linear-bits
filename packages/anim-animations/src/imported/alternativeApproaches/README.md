# Alternative approaches shards

Code variants live as topic shards next to this folder:

`alternativeApproaches.<topic>[N].ts` → aggregated by [`../alternativeApproaches.ts`](../alternativeApproaches.ts).

Prefer adding to an existing topic file over inventing a new numbered shard (`misc3`, `finalCore`, …).
When the barrel grows further, generate an index from these shards instead of hand-editing imports.
