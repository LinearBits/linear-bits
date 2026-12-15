// Package credential issues and verifies proof-of-mastery credentials.
//
// Evidence is assembled from existing learner state — problem_progress canonical
// run evidence (run_passed / run_passed_version, the accepted source and judge
// bundle digests), learning's course evidence (the per-item verdict behind
// course completion: reads, checkpoint passes, verified runs or Recall Dojo
// checks; type-along gates nothing), and ended interview sessions —
// canonicalized with RFC 8785 (JCS), SHA-256 hashed, and
// Ed25519-signed as a self-contained compact JWS. An unguessable public slug
// serves a signature-verifiable page to third parties with no account, so a
// recruiter outside our trust boundary can check a claim without trusting a
// dashboard. Credentials signed by a retired key additionally require the
// service's matching persisted record; legacy anchors do not replace that check.
// An interview attestation's slug goes only to its holder (the candidate, in
// their own credential list): the attesting host's response omits it, so the
// candidate decides whether their name and scores are published.
//
// Problem issuance gates strictly on run_passed = true AND run_passed_version =
// requested content version AND the pass not being assisted (verified after the
// learner viewed the reference solution). Track issuance reads the course
// evidence through CourseEvidenceSource, so it issues exactly when
// learning.CompleteCourseIfEligible would latch the course; assisted problems
// are listed in the bundle's assistedItems.
package credential
