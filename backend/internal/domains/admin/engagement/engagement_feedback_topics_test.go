package engagement

import (
	"testing"
	"time"
)

func TestFeedbackTopicsSeparateFeatureConcernAndPreviousPeriod(t *testing.T) {
	from := time.Date(2026, 10, 15, 0, 0, 0, 0, time.UTC)
	to := from.AddDate(0, 0, 7)
	records := []feedbackRecord{
		{ID: "1", Reference: "FB-1", Kind: "bug", Status: "open", Subject: "Memory room loads slowly", CreatedAt: from.Add(-time.Hour)},
		{ID: "2", Reference: "FB-2", Kind: "bug", Status: "open", Subject: "Memory room is slow", Severity: "high", CreatedAt: from.Add(time.Hour)},
		{ID: "3", Reference: "FB-3", Kind: "bug", Status: "open", Subject: "Memory room performance freezes", CreatedAt: from.Add(2 * time.Hour)},
		{ID: "4", Reference: "FB-4", Kind: "praise", Status: "open", Subject: "Dojo helped me learn", CreatedAt: from.Add(3 * time.Hour)},
	}
	themes, signals, actions := feedbackTopics(records, from, to)
	if len(themes) != 2 || themes[0].Label != "Performance" || themes[0].Count != 2 {
		t.Fatalf("unexpected normalized themes: %+v", themes)
	}
	if len(signals) != 2 || signals[0].Topic != "Performance" || signals[0].Feature != "Memory Rooms" ||
		signals[0].PreviousCount != 1 || signals[0].Count != 2 {
		t.Fatalf("unexpected feedback signals: %+v", signals)
	}
	if len(actions) != 1 || actions[0].Category != "Memory Rooms" || actions[0].Priority != "High" ||
		actions[0].Frequency != 2 || len(actions[0].References) != 2 {
		t.Fatalf("unexpected action plan: %+v", actions)
	}
}

func TestFeedbackTopicsDoNotReopenResolvedReports(t *testing.T) {
	from := time.Date(2026, 10, 15, 0, 0, 0, 0, time.UTC)
	to := from.AddDate(0, 0, 7)
	records := []feedbackRecord{
		{ID: "1", Reference: "FB-1", Kind: "bug", Status: "resolved", Severity: "critical", Subject: "Lost my progress", CreatedAt: from.Add(time.Hour)},
		{ID: "2", Reference: "FB-2", Kind: "bug", Status: "resolved", Severity: "critical", Subject: "Lost my progress again", CreatedAt: from.Add(2 * time.Hour)},
	}
	_, signals, actions := feedbackTopics(records, from, to)
	if len(signals) != 1 || signals[0].UnresolvedCount != 0 || len(actions) != 0 {
		t.Fatalf("resolved reports should not produce open actions: signals=%+v actions=%+v", signals, actions)
	}
}
