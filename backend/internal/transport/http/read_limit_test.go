package server

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
)

func newReadBudgetHandler(apiLimitRate int) http.Handler {
	return corsAPI([]string{"https://good.example"}, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}), apiLimitRate, 30)
}

func serveRead(h http.Handler, path, remote, session string) int {
	req := httptest.NewRequest(http.MethodGet, path, nil)
	req.RemoteAddr = remote
	req.Header.Set("Origin", "https://good.example")
	if session != "" {
		req.AddCookie(&http.Cookie{Name: auth.SessionCookieName, Value: session})
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec.Code
}

// roomLoadPaths is the shape of one memory-room load: ~50 content and
// progress reads.
var roomLoadPaths = func() []string {
	paths := []string{"/api/config/site", "/api/auth/me", "/api/content/catalog", "/api/content/browse"}
	for len(paths) < 50 {
		paths = append(paths,
			fmt.Sprintf("/api/progress/mistakes?page=%d", len(paths)),
			"/api/progress?limit=1500",
			"/api/reviews?limit=1500",
			fmt.Sprintf("/api/learn/memory-rooms/item-%d", len(paths)),
		)
	}
	return paths[:50]
}()

// B10: an audit fetching ~150 GETs four at a time hit "429 rate limit
// exceeded". Each signed-in session reads on its own bucket, and that bucket
// covers several room loads at once even when API_RATE_LIMIT is tuned down.
func TestReadsCoverParallelRoomLoadsPerSession(t *testing.T) {
	for _, apiLimitRate := range []int{120, 30} {
		t.Run(fmt.Sprintf("API_RATE_LIMIT=%d", apiLimitRate), func(t *testing.T) {
			h := newReadBudgetHandler(apiLimitRate)
			const nat = "198.51.100.40:4000"

			// Four parallel workers, twelve room loads: 600 reads in one burst.
			var limited atomic.Int64
			var wg sync.WaitGroup
			for worker := range 4 {
				wg.Add(1)
				go func() {
					defer wg.Done()
					for load := range 3 {
						for _, path := range roomLoadPaths {
							if code := serveRead(h, path, nat, "learner-a"); code != http.StatusOK {
								limited.Add(1)
								t.Errorf("worker %d load %d %s returned %d", worker, load, path, code)
								return
							}
						}
					}
				}()
			}
			wg.Wait()
			if limited.Load() > 0 {
				t.Fatal("parallel room loads in one session were rate limited")
			}

			// A classmate behind the same NAT is not charged for that burst.
			for _, path := range roomLoadPaths {
				if code := serveRead(h, path, nat, "learner-b"); code != http.StatusOK {
					t.Fatalf("classmate read %s returned %d, want 200 on their own budget", path, code)
				}
			}
		})
	}
}

// The read floor must not leak into writes or sign-in: a lowered
// API_RATE_LIMIT still caps writes, and credentials keep their own budget.
func TestReadFloorLeavesWriteAndAuthBudgetsAlone(t *testing.T) {
	h := newReadBudgetHandler(30)
	const addr = "198.51.100.41:4000"
	for i := range 30 {
		if code := serveAPI(h, http.MethodPost, addr, "writer").Code; code != http.StatusOK {
			t.Fatalf("write %d returned %d, want 200 within API_RATE_LIMIT", i, code)
		}
	}
	if code := serveAPI(h, http.MethodPost, addr, "writer").Code; code != http.StatusTooManyRequests {
		t.Fatalf("write past API_RATE_LIMIT returned %d, want 429", code)
	}

	login := func() int {
		req := httptest.NewRequest(http.MethodPost, "/api/auth/login", nil)
		req.RemoteAddr = "198.51.100.42:4000"
		req.Header.Set("Origin", "https://good.example")
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		return rec.Code
	}
	limitedAt := -1
	for i := range credentialRequestsPerMinute * 4 {
		if login() == http.StatusTooManyRequests {
			limitedAt = i
			break
		}
	}
	if limitedAt < 0 || limitedAt > credentialRequestsPerMinute {
		t.Fatalf("sign-in limited at attempt %d, want the credential budget (%d)", limitedAt, credentialRequestsPerMinute)
	}
}

// Cookie rotation still cannot multiply the read budget past one address.
// The address bucket refills while the loop runs (100 reads a second at the
// floor), so the ceiling is the burst plus what the elapsed time earned.
func TestReadsKeepAnAddressCeilingAgainstCookieRotation(t *testing.T) {
	h := newReadBudgetHandler(30)
	const rotator = "198.51.100.43:4000"
	served := 0
	start := time.Now()
	for i := range readsPerAddressPerMinuteFloor + 50 {
		if serveRead(h, "/api/content/catalog", rotator, fmt.Sprintf("forged-%d", i)) != http.StatusOK {
			break
		}
		served++
	}
	refilled := int(time.Since(start).Seconds()*readsPerAddressPerMinuteFloor/60) + 1
	if served < readsPerAddressPerMinuteFloor || served > readsPerAddressPerMinuteFloor+refilled {
		t.Fatalf("rotating cookies read %d times from one address, want the %d ceiling (+%d refilled)",
			served, readsPerAddressPerMinuteFloor, refilled)
	}
}

// One session that has spent its own budget and keeps sending reads must not
// drain the per-address ceiling that classmates behind the same NAT share.
func TestOverBudgetSessionDoesNotDrainItsAddress(t *testing.T) {
	h := newReadBudgetHandler(30)
	const nat = "198.51.100.44:4000"
	started := time.Now()
	served := 0
	for range readsPerSessionPerMinuteFloor + 20 {
		if serveRead(h, "/api/content/catalog", nat, "runaway") == http.StatusOK {
			served++
		}
	}
	// Keep hammering well past the address ceiling's worth of requests.
	for range readsPerAddressPerMinuteFloor {
		if serveRead(h, "/api/content/catalog", nat, "runaway") == http.StatusOK {
			served++
		}
	}
	maxServed := readsPerSessionPerMinuteFloor + 2 +
		int(time.Since(started).Seconds()*float64(readsPerSessionPerMinuteFloor)/60)
	if served > maxServed {
		t.Fatalf("runaway session served %d reads, want at most %d including token refill", served, maxServed)
	}
	for _, path := range roomLoadPaths {
		if code := serveRead(h, path, nat, "classmate"); code != http.StatusOK {
			t.Fatalf("classmate behind the same NAT got %d on %s after a runaway session", code, path)
		}
	}
}
