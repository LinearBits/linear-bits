package learning

import (
	"encoding/hex"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgtype"
)

// B1: the per-item rule behind completion, the course-clear count and track
// credentials. Type-along is not an input (decision 2); an assisted run still
// completes its item and is marked (decision 7).
func TestEvaluateCourseEvidenceRow(t *testing.T) {
	for _, tc := range []struct {
		name     string
		row      courseEvidenceRow
		complete bool
		reason   string
		assisted bool
		version  string
	}{
		{"unread reading", courseEvidenceRow{Kind: "reading"}, false, EvidenceNotRead, false, ""},
		{"read reading", courseEvidenceRow{Kind: "reading", IsRead: true, ReadVersion: "3"}, true, EvidenceRead, false, "3"},
		{"checkpoint below 100", courseEvidenceRow{Kind: "quiz", PassPct: 100, BestPct: 99}, false, EvidenceCheckpointNotPassed, false, ""},
		{"checkpoint at 100", courseEvidenceRow{Kind: "quiz", PassPct: 100, BestPct: 100, CheckpointVersion: "2"}, true, EvidenceCheckpointPassed, false, "2"},
		{"problem without evidence", courseEvidenceRow{Kind: "problem"}, false, EvidenceNeedsRun, false, ""},
		{"problem with recall key", courseEvidenceRow{Kind: "problem", HasRecallKey: true}, false, EvidenceNeedsRunOrRecall, false, ""},
		{"verified run", courseEvidenceRow{Kind: "problem", RunPassed: true, RunVersion: "1"}, true, EvidenceVerifiedRun, false, "1"},
		{"recall pass", courseEvidenceRow{Kind: "problem", HasRecallKey: true, RecallPassed: true, RecallVersion: "r1"}, true, EvidenceRecallDojo, false, "r1"},
		{"assisted run", courseEvidenceRow{Kind: "problem", RunPassed: true, RunAssisted: true, RunVersion: "1"}, true, EvidenceVerifiedRun, true, "1"},
		{"assisted run with recall", courseEvidenceRow{Kind: "problem", RunPassed: true, RunAssisted: true, RecallPassed: true, RecallVersion: "r1"}, true, EvidenceRecallDojo, false, "r1"},
		{"unknown kind", courseEvidenceRow{Kind: "video"}, false, EvidenceUnsupportedKind, false, ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			got := evaluateCourseEvidenceRow(tc.row)
			if got.Complete != tc.complete || got.Reason != tc.reason || got.Assisted != tc.assisted || got.EvidenceVersion != tc.version {
				t.Fatalf("got %+v, want complete=%v reason=%s assisted=%v version=%q",
					got, tc.complete, tc.reason, tc.assisted, tc.version)
			}
		})
	}
}

func TestCourseItemsCompleteNeedsEveryItem(t *testing.T) {
	if courseItemsComplete(nil) {
		t.Fatal("a course with no required items completed")
	}
	if courseItemsComplete([]CourseEvidenceItem{{Complete: true}, {Complete: false}}) {
		t.Fatal("an incomplete item completed the course")
	}
	if !courseItemsComplete([]CourseEvidenceItem{{Complete: true}, {Complete: true, Assisted: true}}) {
		t.Fatal("an assisted item held back course completion")
	}
}

// F3/decision 7: a pass is assisted when its run challenge was issued after
// the learner was served the reference solution.
func TestRunPassAssistedFollowsChallengeIssue(t *testing.T) {
	issued := time.Date(2026, 12, 14, 12, 0, 0, 0, time.UTC)
	for _, tc := range []struct {
		name   string
		viewed pgtype.Timestamptz
		want   bool
	}{
		{"never viewed", pgtype.Timestamptz{}, false},
		{"viewed before the challenge", pgtype.Timestamptz{Time: issued.Add(-time.Minute), Valid: true}, true},
		{"viewed as the challenge was issued", pgtype.Timestamptz{Time: issued, Valid: true}, true},
		{"viewed after the challenge", pgtype.Timestamptz{Time: issued.Add(time.Second), Valid: true}, false},
	} {
		if got := runPassAssisted(tc.viewed, issued); got != tc.want {
			t.Errorf("%s: assisted=%v want %v", tc.name, got, tc.want)
		}
	}
}

// A verified result carrying the judge bundle digest has it recorded with the
// pass, so a problem credential can sign what graded it.
func TestRunAttestationV2PassesTheJudgeBundleDigestThrough(t *testing.T) {
	f := newRunV2Fixture(t)
	_, challenge := f.issue(t, "two-sum", "content-v3", "go")
	digest := strings.Repeat("ab", 32)
	rec := verifyV2(f, f.resultToken(t, challenge, func(c *runResultClaims) { c.JudgeBundleSHA256 = digest }))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if got := hex.EncodeToString(f.store.lastJudgeBundle); got != digest {
		t.Fatalf("judge bundle digest=%q want %q", got, digest)
	}
}
