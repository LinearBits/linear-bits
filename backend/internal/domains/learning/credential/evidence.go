package credential

import (
	"crypto/sha256"
	"encoding/json"
	"time"
)

// isoSeconds formats a timestamp as second-precision UTC RFC 3339 (…Z). Second
// precision keeps the canonical form trivially reproducible in any language
// (e.g. JS `new Date(ms).toISOString().replace(/\.\d+Z$/, 'Z')`), which matters
// because the evidence hash must recompute byte-identically off-platform.
func isoSeconds(t *time.Time) string {
	if t == nil {
		return ""
	}
	return t.UTC().Truncate(time.Second).Format("2006-01-02T15:04:05Z")
}

// int64Slice copies to []any so the canonical encoder sees a supported element
// type (it rejects unknown slice element types).
func int64Slice(xs []int64) []any {
	out := make([]any, len(xs))
	for i, x := range xs {
		out[i] = x
	}
	return out
}

// problemBundle builds the frozen, hashable evidence for a problem credential.
// Only integers/strings/bools appear — never floats — so the JCS hash is stable.
// It carries server-verified facts only: the judge-signed pass, the source it
// accepted and the judge bundle that graded it. Client-pushed counters
// (attempts, streaks, mastered) were signed here once and are not evidence.
func problemBundle(in ProblemEvidenceInput) map[string]any {
	ev := map[string]any{
		"problemId":      in.ProblemID,
		"contentVersion": in.ContentVersion,
		"runPassed":      true,
		"runPassedAt":    isoSeconds(in.RunPassedAt),
	}
	if in.SourceSHA256 != "" {
		ev["sourceSha256"] = in.SourceSHA256
	}
	if in.JudgeBundleSHA256 != "" {
		ev["judgeBundleSha256"] = in.JudgeBundleSHA256
	}
	if in.TranscriptDigest != "" {
		ev["transcriptDigest"] = in.TranscriptDigest
	}
	return ev
}

// rubricScores extracts numeric scores from the interview rubric JSON, tolerating
// either [{score:n}, …] or a bare [n, …]; non-numeric entries are skipped.
func rubricScores(raw []byte) []int64 {
	if len(raw) == 0 {
		return nil
	}
	var items []any
	if json.Unmarshal(raw, &items) != nil {
		return nil
	}
	out := make([]int64, 0, len(items))
	for _, it := range items {
		switch v := it.(type) {
		case float64:
			out = append(out, int64(v))
		case map[string]any:
			if s, ok := v["score"].(float64); ok {
				out = append(out, int64(s))
			}
		}
	}
	return out
}

// interviewBundle builds the frozen evidence for an interview attestation.
// The bundle is served to anyone holding the verify link, so it carries no
// host-written text: a session title often names the candidate, and the
// recommendation is the host's private free-text verdict.
func interviewBundle(in InterviewEvidenceInput) map[string]any {
	return map[string]any{
		"interviewId":    in.InterviewID,
		"contentVersion": in.ContentVersion,
		"canvasLocked":   in.CanvasLocked,
		"rubricScores":   int64Slice(in.RubricScores),
		"timelineDigest": in.TimelineDigest,
		"durationSecs":   in.DurationSecs,
		"endedAt":        isoSeconds(in.EndedAt),
	}
}

// trackBundle builds frozen evidence for a course/track clear credential.
func trackBundle(in TrackEvidenceInput) map[string]any {
	items := make([]any, len(in.ItemDigests))
	for i, d := range in.ItemDigests {
		items[i] = d
	}
	ev := map[string]any{
		"trackId":        in.TrackID,
		"contentVersion": in.ContentVersion,
		"clearedAt":      isoSeconds(in.ClearedAt),
		"itemCount":      int64(in.ItemCount),
		"items":          items,
	}
	if len(in.AssistedItems) > 0 {
		assisted := make([]any, len(in.AssistedItems))
		for i, id := range in.AssistedItems {
			assisted[i] = id
		}
		ev["assistedItems"] = assisted
	}
	return ev
}

// CertificationEvidenceInput is the server-owned standing used to mint a
// Learn certification award. Counts must come from attested / server rows.
type CertificationEvidenceInput struct {
	CertificationID  string
	RulesVersion     string
	ProblemsSolved   int
	CoursesCompleted int
	BestDayStreak    int
	DailyChallenges  int
	ReviewReps       int
}

// certificationBundle builds frozen evidence for a certification claim.
func certificationBundle(in CertificationEvidenceInput) map[string]any {
	return map[string]any{
		"certificationId":  in.CertificationID,
		"rulesVersion":     in.RulesVersion,
		"problemsSolved":   int64(in.ProblemsSolved),
		"coursesCompleted": int64(in.CoursesCompleted),
		"bestDayStreak":    int64(in.BestDayStreak),
		"dailyChallenges":  int64(in.DailyChallenges),
		"reviewReps":       int64(in.ReviewReps),
	}
}

// evidenceHash is SHA-256 over the JCS-canonical evidence bundle.
func evidenceHash(bundle map[string]any) ([]byte, error) {
	canon, err := canonicalJSON(bundle)
	if err != nil {
		return nil, err
	}
	sum := sha256.Sum256(canon)
	return sum[:], nil
}

// signedClaims wraps a frozen evidence bundle with issuance metadata into the
// JWS payload. The verifier recomputes evidenceHash from claims.evidence and
// checks it equals claims.evidenceHashHex before trusting the signature.
func signedClaims(
	credentialID, publicSlug, holderProfileID, subjectKind, subjectID, contentVersion string,
	issuedAt time.Time,
	evidenceHashHex string,
	bundle map[string]any,
) map[string]any {
	return map[string]any{
		"schemaVersion":   schemaVersion,
		"issuer":          issuerID,
		"credentialId":    credentialID,
		"publicSlug":      publicSlug,
		"issuedAt":        isoSeconds(&issuedAt),
		"holder":          map[string]any{"profileId": holderProfileID},
		"subject":         map[string]any{"kind": subjectKind, "id": subjectID, "contentVersion": contentVersion},
		"evidenceHashHex": evidenceHashHex,
		"evidence":        bundle,
	}
}
