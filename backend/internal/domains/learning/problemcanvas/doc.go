// Package problemcanvas stores each learner's built-in study canvas for a
// catalog problem: one opaque Yjs state update per (profile, item), which the
// API saves and returns without inspecting. A study canvas is part of the
// problem rather than a board the learner manages, so it cannot be deleted;
// a reset is a write of a fresh document with reset set, which stamps resetAt.
package problemcanvas
