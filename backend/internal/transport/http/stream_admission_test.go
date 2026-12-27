package server

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/shared/httproute"
)

const jobsStreamPath = "/api/jobs/notifications/stream"

// streamPolicy declares one notification stream the way the embedded Jobs
// runtime does (httproute.Budget), so these tests pin the transport's stream
// pool whether or not Jobs is compiled in.
func streamPolicy() routePolicy {
	return newRoutePolicy(nil, httproute.Budget{
		Method: http.MethodGet, Path: jobsStreamPath, Timeout: maxDeclaredBudget, Stream: true,
	})
}

func streamRequest(session string) *http.Request {
	req := httptest.NewRequest(http.MethodGet, jobsStreamPath, nil)
	req.AddCookie(&http.Cookie{Name: auth.SessionCookieName, Value: session})
	return req
}

// holdStreams opens n streams, each with the session session(i) names, against
// a handler that blocks every stream until its release closes, and returns once
// each has either entered the handler or been refused.
func holdStreams(
	t *testing.T, handler http.Handler, n int, session func(i int) string,
	entered <-chan struct{}, wg *sync.WaitGroup,
) (admitted int, refused []int) {
	t.Helper()
	codes := make(chan int, n)
	for i := 0; i < n; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, streamRequest(session(i)))
			if rec.Code != http.StatusOK {
				codes <- rec.Code
			}
		}(i)
	}
	for admitted+len(refused) < n {
		select {
		case <-entered:
			admitted++
		case code := <-codes:
			refused = append(refused, code)
		}
	}
	return admitted, refused
}

func blockingStreamHandler(entered chan<- struct{}, release <-chan struct{}) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == jobsStreamPath {
			entered <- struct{}{}
			<-release
			w.WriteHeader(http.StatusOK)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})
}

// Every open Jobs tab held a notification stream on a shared admission slot for
// its whole 75 s budget and reconnected at once, so enough tabs answered every
// other API call 503 "server busy". Streams now queue in a pool of their own.
func TestNotificationStreamsCannotExhaustTheSharedAdmissionPool(t *testing.T) {
	const capacity = 8
	const streams = capacity * 2
	entered := make(chan struct{}, streams)
	release := make(chan struct{})
	handler := streamPolicy().admissionLimit(blockingStreamHandler(entered, release), capacity)

	var held sync.WaitGroup
	admitted, refused := holdStreams(t, handler, streams,
		func(i int) string { return fmt.Sprintf("session-%d", i) }, entered, &held)

	for i := 0; i < capacity; i++ {
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/test", nil))
		if rec.Code != http.StatusNoContent {
			close(release)
			held.Wait()
			t.Fatalf("API request %d while %d streams were held = %d, want 204", i, admitted, rec.Code)
		}
	}
	close(release)
	held.Wait()

	if admitted != capacity/2 {
		t.Fatalf("%d streams admitted at once, want the stream pool's %d", admitted, capacity/2)
	}
	for _, code := range refused {
		if code != http.StatusServiceUnavailable {
			t.Fatalf("a stream past the pool answered %d, want 503", code)
		}
	}
}

// One signed-in client holds at most maxNotificationStreamsPerClient streams,
// so a browser with many Jobs tabs cannot fill the stream pool on its own.
func TestNotificationStreamsAreCappedPerClient(t *testing.T) {
	const capacity = 64
	streams := maxNotificationStreamsPerClient + 2
	entered := make(chan struct{}, streams+1)
	release := make(chan struct{})
	handler := streamPolicy().admissionLimit(blockingStreamHandler(entered, release), capacity)

	var held sync.WaitGroup
	admitted, refused := holdStreams(t, handler, streams,
		func(int) string { return "one-browser" }, entered, &held)
	if admitted != maxNotificationStreamsPerClient {
		close(release)
		held.Wait()
		t.Fatalf("one client held %d streams, want %d", admitted, maxNotificationStreamsPerClient)
	}
	for _, code := range refused {
		if code != http.StatusTooManyRequests {
			close(release)
			held.Wait()
			t.Fatalf("a stream past the client cap answered %d, want 429", code)
		}
	}

	// Another client is unaffected by the first one's cap.
	other := make(chan int, 1)
	held.Add(1)
	go func() {
		defer held.Done()
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, streamRequest("another-browser"))
		other <- rec.Code
	}()
	<-entered
	close(release)
	held.Wait()
	if code := <-other; code != http.StatusOK {
		t.Fatalf("another client's stream answered %d, want 200", code)
	}

	// Closed streams give their places back.
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, streamRequest("one-browser"))
	if rec.Code != http.StatusOK {
		t.Fatalf("a new stream after the others closed answered %d, want 200", rec.Code)
	}
}

func TestStreamClientCapReleasesEntries(t *testing.T) {
	c := newStreamClientCap(2)
	first, second := c.acquire("a"), c.acquire("a")
	if !first || !second {
		t.Fatal("first two streams refused")
	}
	if c.acquire("a") {
		t.Fatal("third stream admitted past the cap")
	}
	c.release("a")
	if !c.acquire("a") {
		t.Fatal("released place was not given back")
	}
	c.release("a")
	c.release("a")
	if len(c.open) != 0 {
		t.Fatalf("idle client kept an entry: %v", c.open)
	}
}
