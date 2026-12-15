// Package learning persists user-scoped learner state — per-problem progress, the
// FSRS spaced-repetition schedule, an append-only attempt log, notes, bookmarks,
// course enrollments, assignments, and consent-gated individual coaching.
// Learner routes derive ownership from the authenticated profile. Educator routes
// require content-editor access, and evidence aggregates remain unavailable until
// the learner explicitly shares one or more scopes. The opt-in learning AI route
// accepts only item identifiers and allow-listed prompt fields; grounding and
// identity are always built server-side.
package learning
