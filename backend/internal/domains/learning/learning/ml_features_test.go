package learning

import (
	"testing"
	"time"
)

func TestRankRecommendationCandidatesDeterministic(t *testing.T) {
	now := time.Now()
	cands := []recoCandidate{
		{ItemID: "b", ReasonCode: RecommendationWeakSkill, MasteryPct: 40},
		{ItemID: "a", ReasonCode: RecommendationOverdueReview, DueAt: now},
		{ItemID: "c", ReasonCode: RecommendationWeakSkill, MasteryPct: 20},
	}
	got := rankRecommendationCandidates(cands)
	if got[0].ReasonCode != RecommendationOverdueReview {
		t.Fatalf("overdue should rank first, got %s", got[0].ReasonCode)
	}
	if got[1].ItemID != "c" || got[2].ItemID != "b" {
		t.Fatalf("weaker skill should rank before stronger, got %s then %s", got[1].ItemID, got[2].ItemID)
	}
}
