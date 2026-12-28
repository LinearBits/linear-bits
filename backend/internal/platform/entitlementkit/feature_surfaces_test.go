package entitlementkit

import (
	"slices"
	"testing"
)

func TestFeatureSurfacesCoverEveryFlag(t *testing.T) {
	modules := map[string]bool{}
	for _, m := range FeatureModules {
		modules[m.ID] = true
	}
	for _, key := range AllFlags {
		s, ok := featureSurfaces[key]
		if !ok {
			t.Errorf("flag %s has no feature surface", key)
			continue
		}
		if !modules[s.Module] {
			t.Errorf("flag %s names unknown module %q", key, s.Module)
		}
		if s.Surface == "" {
			t.Errorf("flag %s has no surface description", key)
		}
		if !slices.Contains([]string{"api", "app", "api+app", "none"}, s.Enforcement) {
			t.Errorf("flag %s has enforcement %q", key, s.Enforcement)
		}
		if s.OffMeans != "" && s.OffMeans != "open" && s.OffMeans != "closed" {
			t.Errorf("flag %s has off_means %q", key, s.OffMeans)
		}
		for _, meter := range s.Meters {
			if !slices.Contains(AllMeters, meter) {
				t.Errorf("flag %s links unknown meter %s", key, meter)
			}
		}
	}
	for key := range featureSurfaces {
		if !slices.Contains(AllFlags, key) && key != "problem_videos" && key != "dojo" {
			t.Errorf("feature surface %s is not a known flag", key)
		}
	}
}
