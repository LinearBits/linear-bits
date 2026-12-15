package voiceclone

import (
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func anonymousHarness(t *testing.T) *apiHarness {
	t.Helper()
	harness := newAPIHarness(t, "guest-1", fakeML{})
	handler := NewHandler(
		harness.store,
		staticAuth{caller: &identitykit.Profile{ID: "guest-1", IsAnonymous: true}},
		fakeML{},
		harness.storage,
	)
	mux := http.NewServeMux()
	handler.Register(mux)
	return &apiHarness{handler: handler, store: harness.store, storage: harness.storage, mux: mux}
}

func TestProfileUploadRejectsAnonymousCallers(t *testing.T) {
	harness := anonymousHarness(t)
	request := multipartFileRequest(
		t, "/api/voice/profiles", "file", "sample.wav", "audio/wav", testWAV(6_000),
		map[string]string{"name": "Studio voice"},
	)

	response := serve(harness.mux, request)
	if response.Code != http.StatusUnauthorized {
		t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
	}
	stored, err := harness.store.ListProfiles(t.Context(), "guest-1")
	if err != nil {
		t.Fatal(err)
	}
	if len(stored) != 0 {
		t.Fatalf("anonymous upload created %d profiles", len(stored))
	}
}

func TestJobCreationRejectsAnonymousCallers(t *testing.T) {
	harness := anonymousHarness(t)
	request := httptest.NewRequest(
		http.MethodPost,
		"/api/voice/jobs",
		strings.NewReader(`{"profileId":"47be6415-65f0-4e2b-8e35-58e59f106c3e","mode":"text","text":"hi"}`),
	)
	request.Header.Set("Content-Type", "application/json")

	if response := serve(harness.mux, request); response.Code != http.StatusUnauthorized {
		t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
	}
}

func TestProfileUploadEnforcesPerAccountCap(t *testing.T) {
	harness := newAPIHarness(t, "owner-1", fakeML{})
	for range maxProfilesPerOwner {
		if _, err := harness.store.CreateProfile(
			t.Context(), "owner-1", "voice", "/tmp/sample.wav", "audio/wav", voiceConsentVersion,
		); err != nil {
			t.Fatal(err)
		}
	}
	request := multipartFileRequest(
		t, "/api/voice/profiles", "file", "sample.wav", "audio/wav", testWAV(6_000),
		map[string]string{"name": "one too many"},
	)

	response := serve(harness.mux, request)
	if response.Code != http.StatusTooManyRequests {
		t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
	}
	stored, err := harness.store.ListProfiles(t.Context(), "owner-1")
	if err != nil {
		t.Fatal(err)
	}
	if len(stored) != maxProfilesPerOwner {
		t.Fatalf("stored %d profiles, want the cap of %d", len(stored), maxProfilesPerOwner)
	}
}

// barrierStore makes N concurrent quota checks all observe the same pre-insert
// state. That is the interleaving real concurrent uploads hit: the quota is read
// before the multipart body, and the body takes seconds to arrive, so every
// request in a burst passes the check before any of them has inserted.
type barrierStore struct {
	*memoryStore
	n       int
	mu      sync.Mutex
	arrived int
	release chan struct{}
}

func (s *barrierStore) ListProfiles(ctx context.Context, owner string) ([]VoiceProfile, error) {
	out, err := s.memoryStore.ListProfiles(ctx, owner)
	s.mu.Lock()
	s.arrived++
	if s.arrived == s.n {
		close(s.release)
	}
	s.mu.Unlock()
	select {
	case <-s.release:
	case <-time.After(5 * time.Second):
	}
	return out, err
}

// The per-account cap exists because "letting one upload means unbounded disk and
// model time per visitor". Checked before the insert and not at it, twelve
// simultaneous uploads from one account all passed and all stored a sample.
func TestConcurrentUploadsCannotExceedThePerAccountCap(t *testing.T) {
	storage, err := NewStorage(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	const concurrent = 12
	store := &barrierStore{memoryStore: newMemoryStore(), n: concurrent, release: make(chan struct{})}
	handler := NewHandler(store, staticAuth{caller: &identitykit.Profile{ID: "owner-1"}}, fakeML{}, storage)
	mux := http.NewServeMux()
	handler.Register(mux)
	defer handler.Close()

	codes := make([]int, concurrent)
	var wg sync.WaitGroup
	for i := range concurrent {
		wg.Add(1)
		go func() {
			defer wg.Done()
			request := multipartFileRequest(
				t, "/api/voice/profiles", "file", "sample.wav", "audio/wav", testWAV(6_000),
				consented(map[string]string{"name": "burst"}),
			)
			codes[i] = serve(mux, request).Code
		}()
	}
	wg.Wait()

	created, refused := 0, 0
	for _, code := range codes {
		switch code {
		case http.StatusCreated:
			created++
		case http.StatusTooManyRequests:
			refused++
		default:
			t.Errorf("unexpected status %d in %v", code, codes)
		}
	}
	if created != maxProfilesPerOwner || refused != concurrent-maxProfilesPerOwner {
		t.Fatalf("statuses=%v: %d created and %d refused, want %d and %d",
			codes, created, refused, maxProfilesPerOwner, concurrent-maxProfilesPerOwner)
	}
	stored, err := store.memoryStore.ListProfiles(context.Background(), "owner-1")
	if err != nil {
		t.Fatal(err)
	}
	if len(stored) != maxProfilesPerOwner {
		t.Fatalf("stored %d profiles, want the cap of %d", len(stored), maxProfilesPerOwner)
	}
	// A refused upload must not leave its 15 MiB sample behind.
	entries, err := os.ReadDir(filepath.Join(storage.root, "profiles"))
	if err != nil {
		t.Fatal(err)
	}
	if len(entries) != maxProfilesPerOwner {
		t.Fatalf("%d sample directories on disk, want %d: refused uploads leaked their samples",
			len(entries), maxProfilesPerOwner)
	}
}
