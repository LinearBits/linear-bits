package credential

import (
	"crypto/sha256"
	"encoding/hex"
	"reflect"
	"strings"
	"testing"
	"time"
)

func fixedProblemInput() ProblemEvidenceInput {
	at := time.Date(2026, 1, 2, 3, 4, 5, 0, time.UTC)
	return ProblemEvidenceInput{
		ProblemID:         "two-sum",
		ContentVersion:    "v3",
		RunPassed:         true,
		RunPassedVersion:  "v3",
		RunPassedAt:       &at,
		SourceSHA256:      strings.Repeat("ab", 32),
		JudgeBundleSHA256: strings.Repeat("cd", 32),
	}
}

// Locks the evidence schema, key ordering, and second-precision time format. A
// change here changes every future evidence hash, so it must be intentional.
func TestProblemBundle_CanonicalGolden(t *testing.T) {
	canon, err := canonicalJSON(problemBundle(fixedProblemInput()))
	if err != nil {
		t.Fatal(err)
	}
	want := `{"contentVersion":"v3","judgeBundleSha256":"` + strings.Repeat("cd", 32) +
		`","problemId":"two-sum","runPassed":true,"runPassedAt":"2026-01-02T03:04:05Z","sourceSha256":"` +
		strings.Repeat("ab", 32) + `"}`
	if string(canon) != want {
		t.Fatalf("bundle canonical mismatch\n got: %s\nwant: %s", canon, want)
	}
}

// B6/F12: client-pushed counters are not evidence and never enter the bundle.
func TestProblemBundle_CarriesNoClientCounters(t *testing.T) {
	bundle := problemBundle(fixedProblemInput())
	for _, key := range []string{"attempts", "bestStreak", "correct", "mastered"} {
		if _, ok := bundle[key]; ok {
			t.Fatalf("problem evidence signs client counter %q: %v", key, bundle)
		}
	}
}

// B1/B7/F3: the track bundle signs each item at the version its evidence was
// recorded at and names assisted problems.
func TestTrackEvidenceFromCourseEvidence(t *testing.T) {
	cleared := time.Date(2026, 5, 6, 7, 8, 9, 0, time.UTC)
	in, ok := trackEvidenceFrom(CourseEvidence{
		CourseID: "arrays", Complete: true, CompletedAt: &cleared,
		Items: []CourseEvidenceItem{
			{ItemID: "intro", Kind: "reading", ContentVersion: "1.10", Complete: true},
			{ItemID: "check", Kind: "quiz", ContentVersion: "1.2", EvidenceVersion: "1.1", Complete: true},
			{ItemID: "two-sum", Kind: "problem", ContentVersion: "1.9", EvidenceVersion: "1.9", Complete: true, Assisted: true},
		},
	}, time.Now())
	if !ok {
		t.Fatal("complete course evidence produced no track evidence")
	}
	want := []string{"problem:two-sum:1.9", "quiz:check:1.1", "reading:intro:unrecorded"}
	if !reflect.DeepEqual(in.ItemDigests, want) || in.ItemCount != 3 {
		t.Fatalf("digests=%v count=%d, want %v", in.ItemDigests, in.ItemCount, want)
	}
	if !reflect.DeepEqual(in.AssistedItems, []string{"two-sum"}) {
		t.Fatalf("assisted=%v", in.AssistedItems)
	}
	if in.ContentVersion != "1.10" || !in.ClearedAt.Equal(cleared) || in.TrackID != "arrays" {
		t.Fatalf("track evidence=%+v", in)
	}
	canon, err := canonicalJSON(trackBundle(*in))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(canon), `"assistedItems":["two-sum"]`) {
		t.Fatalf("bundle does not mark assisted items: %s", canon)
	}

	if _, ok := trackEvidenceFrom(CourseEvidence{CourseID: "arrays", Complete: true, Items: []CourseEvidenceItem{
		{ItemID: "intro", Kind: "reading", Complete: false},
	}}, time.Now()); ok {
		t.Fatal("an incomplete item produced track evidence")
	}
}

func TestEvidenceHash_Reproducible(t *testing.T) {
	bundle := problemBundle(fixedProblemInput())
	h1, err := evidenceHash(bundle)
	if err != nil {
		t.Fatal(err)
	}
	h2, _ := evidenceHash(bundle)
	if hex.EncodeToString(h1) != hex.EncodeToString(h2) {
		t.Fatal("evidence hash not stable across calls")
	}
	canon, _ := canonicalJSON(bundle)
	sum := sha256.Sum256(canon)
	if hex.EncodeToString(h1) != hex.EncodeToString(sum[:]) {
		t.Fatal("evidence hash is not sha256 of the canonical bytes")
	}
}

// End-to-end mirror of the offline verifier: sign the claims, verify the
// signature, then independently recompute the evidence hash from the recovered
// claims.evidence and confirm it matches claims.evidenceHashHex.
func TestClaims_SignAndReverify(t *testing.T) {
	s := newTestSigner(t)
	in := fixedProblemInput()
	bundle := problemBundle(in)
	hash, _ := evidenceHash(bundle)
	issuedAt := time.Date(2026, 7, 24, 12, 0, 0, 0, time.UTC)

	claims := signedClaims(
		"cred-123", "slug-abc", "holder-1", SubjectProblem, in.ProblemID,
		in.ContentVersion, issuedAt, hex.EncodeToString(hash), bundle,
	)
	payload, err := canonicalJSON(claims)
	if err != nil {
		t.Fatal(err)
	}
	jws, err := s.SignCompactJWS(payload)
	if err != nil {
		t.Fatal(err)
	}

	recovered, _, err := s.VerifyCompactJWS(jws)
	if err != nil {
		t.Fatalf("verify: %v", err)
	}
	// Recompute the evidence hash the way an off-platform verifier would.
	reparsed, err := canonicalJSON(claims["evidence"])
	if err != nil {
		t.Fatal(err)
	}
	sum := sha256.Sum256(reparsed)
	if hex.EncodeToString(sum[:]) != claims["evidenceHashHex"] {
		t.Fatal("recomputed evidence hash does not match claims.evidenceHashHex")
	}
	if string(recovered) != string(payload) {
		t.Fatal("recovered payload differs from signed payload")
	}
}

func TestInterviewBundle_NoFloats(t *testing.T) {
	end := time.Date(2026, 3, 4, 5, 6, 7, 0, time.UTC)
	in := InterviewEvidenceInput{
		InterviewID:    "iv-1",
		Title:          "Graph traversal",
		ContentVersion: "interview",
		CanvasLocked:   true,
		Recommendation: "strong-hire",
		RubricScores:   []int64{4, 5, 3},
		TimelineDigest: "deadbeef",
		DurationSecs:   2700,
		EndedAt:        &end,
	}
	if _, err := canonicalJSON(interviewBundle(in)); err != nil {
		t.Fatalf("interview bundle must canonicalize: %v", err)
	}
}

// The verify link is public; host-written text must not be frozen into it.
func TestInterviewBundle_OmitsHostWrittenText(t *testing.T) {
	bundle := interviewBundle(InterviewEvidenceInput{
		InterviewID:    "iv-1",
		Title:          "Interview with Ada Lovelace",
		Recommendation: "No hire: struggled with recursion",
		RubricScores:   []int64{2, 3},
	})
	for _, key := range []string{"title", "recommendation"} {
		if _, ok := bundle[key]; ok {
			t.Fatalf("public interview evidence carries %q: %v", key, bundle)
		}
	}
	if bundle["interviewId"] != "iv-1" {
		t.Fatalf("interview id missing from evidence: %v", bundle)
	}
}
