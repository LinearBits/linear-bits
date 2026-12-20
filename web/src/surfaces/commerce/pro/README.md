# Pro pages

`/pro` lists every Pro feature with the viewer's access and live balances. `/pro/<feature>` explains
one feature, compares it with Free and opens it. Both pages are gated by the `billing` release flag.

## Where things live

| Part                                                                       | Location                                                                         |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| What a feature is: copy, plan key, meters, entry page                      | `web/src/lib/billing/proFeatures/features/<feature>.ts`                          |
| Order, groups and lookups by id, plan key or upgrade source                | `web/src/lib/billing/proFeatures/registry.ts`                                    |
| Who is looking: guest, Free, Pro, staff, or a plan that cannot be read yet | `hooks/useProViewer.ts`                                                          |
| Which plan holds each feature, from the live catalog                       | `web/src/surfaces/commerce/billing/usage/useProCatalog.ts`                       |
| Which features and entry pages release flags leave on                      | `web/src/hooks/useProRelease.ts`                                                 |
| What this viewer can do with it                                            | `hooks/proAccess.ts` (the rules) and `hooks/useProFeatureAccess.ts` (the inputs) |
| Live balances                                                              | `hooks/useProFeatureUsage.ts`                                                    |
| The one next step: open, upgrade or sign in                                | `hooks/useProFeatureAction.ts`                                                   |
| Pages                                                                      | `pages/ProHubPage.tsx`, `pages/ProFeaturePage.tsx`                               |

The registry is in `lib` so that billing, the upgrade dialog and the plan gates read the same entry.
It imports no surface.

## Add a Pro feature

1. Add the flag or meter on the server first. See
   [Pro features](../../../../../docs/BILLING-ENGINE.md#pro-features). The registry describes a
   feature and never grants it.
2. Add `features/<feature>.ts` with `defineProFeature` and list it in `registry.ts`.
3. Read every number from the `facts` argument, so an operator's edit to Usage limits reaches the
   copy. Do not type a limit.
4. If a release flag other than the entry page's own can turn the feature off, name it in `release`
   or `rollout`. The hub, the perks card and the comparison then hide or close it with that flag.

The feature then appears on the hub, on its own page, in the usage page's perks, in the Free and Pro
comparison, in the plan gate's preview and in the upgrade dialog. `pages/ProPage.test.tsx` fails when
the catalog sells a Pro-only feature that the registry does not explain. `hooks/useProFeatureAccess.test.ts`
covers each kind of viewer against a faked billing provider.
