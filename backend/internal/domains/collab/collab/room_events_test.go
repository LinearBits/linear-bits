package collab

import (
	"bytes"
	"context"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

// gatedLockStore holds the first SetLocked until released, the way a slow
// database holds one write while a later one gets through.
type gatedLockStore struct {
	fakeRoomStore
	first   chan struct{}
	release chan struct{}
	once    sync.Once
}

func (s *gatedLockStore) UpdateLocked(ctx context.Context, code, owner string, locked bool) error {
	gate := false
	s.once.Do(func() { gate = true })
	if gate {
		close(s.first)
		<-s.release
	}
	return s.fakeRoomStore.UpdateLocked(ctx, code, owner, locked)
}

// A host locks then unlocks the board. Each change used to be written by its
// own goroutine, so a lock write held up by the database landed after the
// unlock and the room record kept the board locked against the host's last
// word once the room emptied.
func TestRoomPolicyChangesAreStoredInOrder(t *testing.T) {
	store := &gatedLockStore{
		fakeRoomStore: *ownedBoard(),
		first:         make(chan struct{}),
		release:       make(chan struct{}),
	}
	h := boardHandler(ownerID, nil, &store.fakeRoomStore)
	WithRoomStore(store)(h)
	h.RoomPolicyChanged(freeformRoom, ownerID, true)
	<-store.first
	h.RoomPolicyChanged(freeformRoom, ownerID, false)
	time.Sleep(50 * time.Millisecond)
	close(store.release)

	deadline := time.Now().Add(2 * time.Second)
	for {
		h.lockWrites.mu.Lock()
		idle := len(h.lockWrites.slots) == 0
		h.lockWrites.mu.Unlock()
		if idle {
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("the lock writes never settled")
		}
		time.Sleep(5 * time.Millisecond)
	}
	store.mu.Lock()
	locked := store.room.Locked
	store.mu.Unlock()
	if locked {
		t.Fatal("the stored lock is the host's earlier choice, not its last")
	}
}

// Each relay re-check is an authz call per live connection on one loopback
// budget all rooms share, so a host toggling the lock in a loop spent it for
// everyone. Requests for one document fold into the re-check about to run, or
// into one trailing re-check while one runs or is spaced out.
func TestRevokeDocumentCoalescesPerDocument(t *testing.T) {
	previous := revokeSpacing
	revokeSpacing = 200 * time.Millisecond
	t.Cleanup(func() { revokeSpacing = previous })
	var hits atomic.Int32
	relay := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		hits.Add(1)
		w.WriteHeader(http.StatusAccepted)
	}))
	t.Cleanup(relay.Close)
	t.Setenv("HOCUSPOCUS_AUTH_SECRET", "relay-secret")
	t.Setenv("HOCUSPOCUS_REVOKE_URL", relay.URL+"/revoke")

	h := NewHandler(nil, nil)
	waitFor := func(want int32) {
		t.Helper()
		deadline := time.Now().Add(2 * time.Second)
		for hits.Load() < want && time.Now().Before(deadline) {
			time.Sleep(5 * time.Millisecond)
		}
	}
	burst := func() {
		for i := 0; i < 50; i++ {
			h.RevokeDocument(freeformRoom)
		}
	}
	burst()
	waitFor(1)
	burst()
	waitFor(2)
	time.Sleep(3 * revokeSpacing)
	if got := hits.Load(); got != 2 {
		t.Fatalf("relay re-checks = %d for two bursts of 50, want 2", got)
	}
	h.RevokeDocument(freeformRoom)
	waitFor(3)
	if got := hits.Load(); got != 3 {
		t.Fatalf("a request after the queue drained = %d hits, want 3", got)
	}
}

func TestSendRevokeReportsARefusingRelay(t *testing.T) {
	relay := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		http.Error(w, "unauthorized", http.StatusUnauthorized)
	}))
	t.Cleanup(relay.Close)
	t.Setenv("HOCUSPOCUS_AUTH_SECRET", "relay-secret")
	t.Setenv("HOCUSPOCUS_REVOKE_URL", relay.URL+"/revoke")

	var logged bytes.Buffer
	previous := slog.Default()
	slog.SetDefault(slog.New(slog.NewTextHandler(&logged, nil)))
	t.Cleanup(func() { slog.SetDefault(previous) })

	NewHandler(nil, nil).sendRevoke(freeformRoom)
	if !strings.Contains(logged.String(), "relay refused revoke") || !strings.Contains(logged.String(), "status=401") {
		t.Fatalf("a refused revoke left no trace: %q", logged.String())
	}
}
