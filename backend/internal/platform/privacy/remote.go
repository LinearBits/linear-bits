package privacy

import (
	"context"
	"fmt"
	"strings"
)

// RemoteParticipant represents an isolated satellite service (Learn, ERP, or
// Jobs) that participates in Core Platform's two-phase GDPR portability export
// (Art. 20) and erasure (Art. 17) workflows over signed HTTP APIs.
type RemoteParticipant interface {
	// Name returns a stable identifier for logging and export/erasure attribution.
	Name() string
	// CheckErasure performs pre-flight checks before Core anonymizes identity.users
	// (e.g., whether a member is the sole admin of any remote ERP workspace).
	CheckErasure(ctx context.Context, profileID, verifiedEmail string) error
	// Erase removes or scrubs member data held by the remote service.
	Erase(ctx context.Context, profileID, verifiedEmail string) error
	// Export retrieves portable member records held by the remote service.
	Export(ctx context.Context, profileID, verifiedEmail string) (map[string]any, error)
}

// RemoteCoordinator fans out privacy checks, exports, and erasures across
// registered remote participants. Any non-nil error fails closed so a partial
// export or blocked erasure never succeeds silently.
type RemoteCoordinator struct {
	participants []RemoteParticipant
}

// NewRemoteCoordinator returns a coordinator for non-nil participants.
func NewRemoteCoordinator(participants ...RemoteParticipant) *RemoteCoordinator {
	filtered := make([]RemoteParticipant, 0, len(participants))
	for _, p := range participants {
		if p != nil && strings.TrimSpace(p.Name()) != "" {
			filtered = append(filtered, p)
		}
	}
	return &RemoteCoordinator{participants: filtered}
}

// Active reports whether at least one remote participant is registered.
func (c *RemoteCoordinator) Active() bool {
	return c != nil && len(c.participants) > 0
}

// CheckErasure validates every participant before destructive changes occur.
func (c *RemoteCoordinator) CheckErasure(ctx context.Context, profileID, verifiedEmail string) error {
	if c == nil {
		return nil
	}
	for _, p := range c.participants {
		if err := p.CheckErasure(ctx, profileID, verifiedEmail); err != nil {
			return fmt.Errorf("privacy remote pre-check (%s): %w", p.Name(), err)
		}
	}
	return nil
}

// Erase invokes remote erasure on each participant sequentially in registration order.
func (c *RemoteCoordinator) Erase(ctx context.Context, profileID, verifiedEmail string) error {
	if c == nil {
		return nil
	}
	for _, p := range c.participants {
		if err := p.Erase(ctx, profileID, verifiedEmail); err != nil {
			return fmt.Errorf("privacy remote erase (%s): %w", p.Name(), err)
		}
	}
	return nil
}

// Export collects portable member records from every participant and merges
// them into a map, failing closed on any remote error or duplicate key.
func (c *RemoteCoordinator) Export(ctx context.Context, profileID, verifiedEmail string) (map[string]any, error) {
	if c == nil || len(c.participants) == 0 {
		return nil, nil
	}
	merged := make(map[string]any)
	for _, p := range c.participants {
		section, err := p.Export(ctx, profileID, verifiedEmail)
		if err != nil {
			return nil, fmt.Errorf("privacy remote export (%s): %w", p.Name(), err)
		}
		for k, v := range section {
			if _, exists := merged[k]; exists {
				return nil, fmt.Errorf("privacy remote export (%s): duplicate key %q", p.Name(), k)
			}
			merged[k] = v
		}
	}
	return merged, nil
}
