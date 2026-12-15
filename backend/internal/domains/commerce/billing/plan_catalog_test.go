package billing

import (
	"slices"
	"testing"
)

func TestLearnCatalogFeaturesRejectsJobsOnlyCapabilities(t *testing.T) {
	got := learnCatalogFeatures([]string{"learn", "jobtrace", "plans", "auto_apply"})
	if want := []string{"learn", "plans"}; !slices.Equal(got, want) {
		t.Fatalf("learn catalog features = %v, want %v", got, want)
	}
}
