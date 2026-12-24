# Docs (`/admin/docs`)

Console access rules are in [docs/ADMIN-CONSOLE.md](../../../../../../../docs/ADMIN-CONSOLE.md).

`/admin/docs` is the owner-only implementation handbook. It opens on machine learning and contains
architecture diagrams, the 20 insight models with their methods, evidence, evaluation and consumers,
the training/promotion/serving path, hosted AI and embedding contracts, and a component map of the
application, learning surfaces, platform data, delivery, and every shared interface part with its
rule and a working example (`?section=interface`; a new component in `packages/design/src/ui` needs
an entry in one of the `InterfaceParts*.tsx` groups). Area and chapter tabs keep the pages
short; model-family and component-group tabs open focused detail dialogs. Search finds chapters,
models, and components in one dialog. `?section=` deep-links to a chapter, while `?model=` and
`?component=` open a detail; Sources opens the owning files and canonical guides for the current
chapter. The separate **Pages & Docs** module edits published help and marketing pages; it does not
own this source-controlled engineering reference. ML Lab remains the live source for deployed model
versions, metrics, and promotion status.
