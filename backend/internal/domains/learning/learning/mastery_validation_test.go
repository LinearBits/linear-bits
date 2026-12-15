package learning

import (
	"testing"
	"time"
)

func TestStatisticalMasteryClampsPercentagesAndKeepsEvidence(t *testing.T) {
	stats := []SkillMasteryStat{
		{SkillID: "arrays", MasteryPct: -5, EvidenceCount: 3},
		{SkillID: "graphs", MasteryPct: 64, EvidenceCount: 4},
		{SkillID: "trees", MasteryPct: 200, EvidenceCount: 5},
	}
	result := statisticalMastery(stats)
	for i, want := range []int{0, 64, 100} {
		got := result[i]
		if got.MasteryPct != want || got.Source != "statistical" ||
			got.SkillID != stats[i].SkillID || got.EvidenceCount != stats[i].EvidenceCount {
			t.Fatalf("statistical mastery of %+v = %+v, want %d percent", stats[i], got, want)
		}
	}
}

func TestMasteryResponseDoesNotExtendCachedStatsLifetime(t *testing.T) {
	h := &Handler{}
	h.storeMasteryStats("owner", []SkillMasteryStat{{SkillID: "arrays", MasteryPct: 50}})
	h.masteryCache.mu.Lock()
	ent := h.masteryCache.entries["owner"]
	statsExpiry := time.Now().Add(5 * time.Second)
	ent.expiresAt = statsExpiry
	h.masteryCache.entries["owner"] = ent
	h.masteryCache.mu.Unlock()

	h.storeMasteryResponse("owner", []SkillMasteryDTO{{SkillID: "arrays", MasteryPct: 50}})

	h.masteryCache.mu.Lock()
	got := h.masteryCache.entries["owner"].expiresAt
	h.masteryCache.mu.Unlock()
	if !got.Equal(statsExpiry) {
		t.Fatalf("expiresAt = %v, want the stats' original expiry %v", got, statsExpiry)
	}
}

func TestMasteryResponseStartsTTLForFreshEntry(t *testing.T) {
	h := &Handler{}
	before := time.Now()
	h.storeMasteryResponse("owner", []SkillMasteryDTO{{SkillID: "arrays"}})
	h.masteryCache.mu.Lock()
	got := h.masteryCache.entries["owner"].expiresAt
	h.masteryCache.mu.Unlock()
	if got.Before(before.Add(masteryResponseCacheTTL)) {
		t.Fatalf("fresh entry expiresAt = %v, want a full TTL", got)
	}
}
