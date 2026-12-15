// Package clienterror captures browser crash beacons.
//
// React error boundaries contain a render crash, so the throw never reaches a
// window handler and a vendor SDK's global integration never sees it. The
// frontend beacons a compact, already-redacted envelope to POST
// /api/client-errors instead; this package validates, clamps and stores it.
//
// Two properties shape everything here. The endpoint is unauthenticated — the
// crashes worth seeing most happen to logged-out visitors — so the payload is
// treated as hostile: hard byte cap, per-field clamps, no unbounded bags. And a
// crash report must never become a second incident, so once the payload parses
// the handler answers 202 no matter what the store did.
package clienterror
