package admin

import (
	"context"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type stubProfileStore struct {
	ProfileStore
}

func (stubProfileStore) ProfileByID(_ context.Context, id string) (*identitykit.Profile, error) {
	return &identitykit.Profile{ID: id, Email: id + "@example.test", DisplayName: id}, nil
}

func TestERPSyncDispatcherCoalescesAndDrains(t *testing.T) {
	started := make(chan struct{})
	release := make(chan struct{})
	var mu sync.Mutex
	seen := make([]string, 0, 3)

	h := NewHandler(nil, stubProfileStore{}, nil, nil, nil, WithERPSyncHook(func(_ context.Context, profileID, _, _ string) {
		mu.Lock()
		first := len(seen) == 0
		seen = append(seen, profileID)
		mu.Unlock()
		if first {
			close(started)
			<-release
		}
	}))

	h.enqueueERPSync("p1")
	<-started
	// Duplicate IDs while p1 is running coalesce to one queued entry.
	h.enqueueERPSync("p2")
	h.enqueueERPSync("p2")
	h.enqueueERPSync("p3")
	close(release)

	deadline := time.Now().Add(2 * time.Second)
	for {
		h.erpSyncState.mu.Lock()
		done := !h.erpSyncState.running && len(h.erpSyncState.queue) == 0 && len(h.erpSyncState.pending) == 0
		h.erpSyncState.mu.Unlock()
		if done {
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("erp sync dispatcher did not drain")
		}
		time.Sleep(5 * time.Millisecond)
	}

	mu.Lock()
	defer mu.Unlock()
	if len(seen) != 3 || seen[0] != "p1" || seen[1] != "p2" || seen[2] != "p3" {
		t.Fatalf("seen = %v, want [p1 p2 p3]", seen)
	}
}
