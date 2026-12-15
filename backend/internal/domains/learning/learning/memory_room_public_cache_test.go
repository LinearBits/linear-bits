package learning

import (
	"context"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

func TestPublicMemoryRoomPayloadCacheExpiresIdleWithoutClearingRefresh(t *testing.T) {
	var c publicMemoryRoomPayloadCache[string]
	first := time.Now()
	c.mu.Lock()
	c.at = first
	c.payload = []string{"first"}
	second := first.Add(time.Nanosecond)
	c.at = second
	c.payload = []string{"second"}
	c.mu.Unlock()

	c.expireIfCurrent(0, first)
	c.mu.Lock()
	if len(c.payload) != 1 || c.payload[0] != "second" {
		c.mu.Unlock()
		t.Fatal("old expiry cleared the refreshed payload")
	}
	c.mu.Unlock()
	c.expireAfter(0, second, 10*time.Millisecond)

	deadline := time.Now().Add(2 * time.Second)
	for {
		c.mu.Lock()
		cleared := c.at.IsZero() && c.payload == nil
		c.mu.Unlock()
		if cleared {
			return
		}
		if time.Now().After(deadline) {
			t.Fatal("expired public payload remained resident while idle")
		}
		time.Sleep(time.Millisecond)
	}
}

func TestPublicMemoryRoomPayloadCacheCoalescesConcurrentMisses(t *testing.T) {
	var c publicMemoryRoomPayloadCache[string]
	var calls atomic.Int32
	started := make(chan struct{})
	release := make(chan struct{})
	fetch := func(context.Context) ([]string, error) {
		if calls.Add(1) == 1 {
			close(started)
			<-release
		}
		return []string{"shared"}, nil
	}
	var readers sync.WaitGroup
	for range 24 {
		readers.Add(1)
		go func() {
			defer readers.Done()
			out, err := c.load(context.Background(), time.Second, fetch)
			if err != nil || len(out) != 1 || out[0] != "shared" {
				t.Errorf("out=%v err=%v", out, err)
			}
		}()
	}
	<-started
	time.Sleep(20 * time.Millisecond)
	close(release)
	readers.Wait()
	if got := calls.Load(); got != 1 {
		t.Fatalf("concurrent misses made %d fetches, want 1", got)
	}
}
