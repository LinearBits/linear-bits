package database

import (
	"slices"
	"testing"
)

func currentFreePracticeFixture() FreePracticeContractStatus {
	return FreePracticeContractStatus{
		TemplatePublished: true,
		ConfigCurrent:     true,
		ItemCount:         len(canonicalFreePracticeItemIDs),
		UniqueCount:       len(canonicalFreePracticeItemIDs),
		PublishedCount:    len(canonicalFreePracticeItemIDs),
		ItemIDs:           slices.Clone(canonicalFreePracticeItemIDs),
		CourseIDs:         slices.Clone(canonicalFreePracticeCourseIDs),
	}
}

func TestFreePracticeContractRequiresExactPublishedOrderAndCoverage(t *testing.T) {
	current := currentFreePracticeFixture()
	if !freePracticeContractCurrent(current) {
		t.Fatal("canonical free-practice contract must be current")
	}
	for name, mutate := range map[string]func(*FreePracticeContractStatus){
		"template unpublished": func(s *FreePracticeContractStatus) { s.TemplatePublished = false },
		"config stale":         func(s *FreePracticeContractStatus) { s.ConfigCurrent = false },
		"missing item":         func(s *FreePracticeContractStatus) { s.ItemIDs = s.ItemIDs[:23] },
		"wrong order": func(s *FreePracticeContractStatus) {
			s.ItemIDs[0], s.ItemIDs[1] = s.ItemIDs[1], s.ItemIDs[0]
		},
		"unpublished item": func(s *FreePracticeContractStatus) { s.PublishedCount = len(canonicalFreePracticeItemIDs) - 1 },
		"missing course":   func(s *FreePracticeContractStatus) { s.CourseIDs = s.CourseIDs[:len(canonicalFreePracticeCourseIDs)-1] },
	} {
		t.Run(name, func(t *testing.T) {
			stale := currentFreePracticeFixture()
			mutate(&stale)
			if freePracticeContractCurrent(stale) {
				t.Fatalf("stale contract accepted: %+v", stale)
			}
		})
	}
}
