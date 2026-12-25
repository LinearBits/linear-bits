// Package freeaccess owns the free tier: what a visitor may practise without
// Pro. Problems outside it are hard-locked, including their statement, lesson
// body, and narrative.
//
// The policy has two halves, unioned and never subtractive:
//
//   - the curated LIST — an admin-authored, ordered set of item ids, which is
//     also the "Free Practice Plan" a learner can start and the head of which
//     is the guest taste window;
//   - category RULES — "every Easy problem", "the whole System Design
//     chapter" — which describe shapes rather than ids, so the policy does not
//     rot every time a problem is added or re-rated.
//
// Underneath both sits the legacy starter allowance (the first problem of each
// chapter). Settings.KeepStarterProblems defaults TRUE, which is what makes
// publishing a policy a strict WIDENING: no visitor loses access to a problem
// they could open before. Turning it off makes the list and the rules the
// complete definition of free, and is the only way to narrow.
//
// The list is stored as the plan template marked is_free_set (migration 164) so
// one authored list is both the gate and the "Free Practice Plan" a learner can
// start. The switchboard lives in the `freeAccess` row of platform.site_config,
// so it flips without a deploy.
//
// This package is HTTP-free so the content and run layers can consult the gate
// without importing internal/admin. The admin routes that edit the list
// delegate here.
package freeaccess
