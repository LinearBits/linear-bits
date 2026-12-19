package featureflags

import "context"

// Snapshot returns a private copy the caller may keep or mutate.
func (s *Service) Snapshot(ctx context.Context) Snapshot {
	return cloneSnapshot(s.sharedSnapshot(ctx))
}

// PublicFlagsWithExtensions returns a fresh public-flag map without cloning
// the full Snapshot metadata slice and maps.
func (s *Service) PublicFlagsWithExtensions(ctx context.Context) map[string]bool {
	return s.sharedSnapshot(ctx).PublicFlagsWithExtensions()
}

// FeatureEnabled reports whether key is currently effective without cloning.
func (s *Service) FeatureEnabled(ctx context.Context, key Key) bool {
	state, ok := s.sharedSnapshot(ctx).State(key)
	return ok && state.Effective
}
