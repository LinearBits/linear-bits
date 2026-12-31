package auth

import (
	"bufio"
	"context"
	"fmt"
	"net"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/garnet"
)

type memorySessionStore struct {
	mu      sync.Mutex
	data    map[string][]byte
	finds   int
	commits int
	deletes int
}

func (m *memorySessionStore) Find(t string) ([]byte, bool, error) {
	return m.FindCtx(context.Background(), t)
}
func (m *memorySessionStore) FindCtx(_ context.Context, t string) ([]byte, bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.finds++
	b, ok := m.data[t]
	return b, ok, nil
}
func (m *memorySessionStore) Commit(t string, b []byte, _ time.Time) error {
	return m.CommitCtx(context.Background(), t, b, time.Now().Add(time.Minute))
}
func (m *memorySessionStore) CommitCtx(_ context.Context, t string, b []byte, _ time.Time) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.commits++
	m.data[t] = append([]byte(nil), b...)
	return nil
}
func (m *memorySessionStore) Delete(t string) error {
	return m.DeleteCtx(context.Background(), t)
}
func (m *memorySessionStore) DeleteCtx(_ context.Context, t string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.deletes++
	delete(m.data, t)
	return nil
}

func startFakeGarnet(t *testing.T) string {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = ln.Close() })
	var mu sync.Mutex
	kv := map[string][]byte{}
	readBulk := func(r *bufio.Reader) ([]string, error) {
		line, err := r.ReadString('\n')
		if err != nil {
			return nil, err
		}
		var n int
		if _, err := fmt.Sscanf(strings.TrimSpace(line), "*%d", &n); err != nil {
			return nil, err
		}
		out := make([]string, n)
		for i := range n {
			hdr, err := r.ReadString('\n')
			if err != nil {
				return nil, err
			}
			var sz int
			if _, err := fmt.Sscanf(strings.TrimSpace(hdr), "$%d", &sz); err != nil {
				return nil, err
			}
			buf := make([]byte, sz+2)
			if _, err := r.Read(buf); err != nil {
				return nil, err
			}
			out[i] = string(buf[:sz])
		}
		return out, nil
	}
	go func() {
		for {
			c, err := ln.Accept()
			if err != nil {
				return
			}
			go func(conn net.Conn) {
				defer func() { _ = conn.Close() }()
				r := bufio.NewReader(conn)
				for {
					cmd, err := readBulk(r)
					if err != nil || len(cmd) == 0 {
						return
					}
					switch strings.ToUpper(cmd[0]) {
					case "SET":
						mu.Lock()
						kv[cmd[1]] = []byte(cmd[2])
						mu.Unlock()
						_, _ = conn.Write([]byte("+OK\r\n"))
					case "GET":
						mu.Lock()
						b, ok := kv[cmd[1]]
						mu.Unlock()
						if !ok {
							_, _ = conn.Write([]byte("$-1\r\n"))
						} else {
							_, _ = fmt.Fprintf(conn, "$%d\r\n%s\r\n", len(b), b)
						}
					case "DEL":
						mu.Lock()
						delete(kv, cmd[1])
						mu.Unlock()
						_, _ = conn.Write([]byte(":1\r\n"))
					default:
						_, _ = conn.Write([]byte("+OK\r\n"))
					}
				}
			}(c)
		}
	}()
	return "redis://" + ln.Addr().String()
}

type expiryMemorySessionStore struct {
	memorySessionStore
	expiry time.Time
}

func (e *expiryMemorySessionStore) findWithExpiry(_ context.Context, t string) ([]byte, time.Time, bool, error) {
	b, ok, err := e.FindCtx(context.Background(), t)
	return b, e.expiry, ok, err
}

func TestGarnetSessionStoreCapsReadTTLAndEvictsOnCommitPutFailure(t *testing.T) {
	t.Parallel()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = ln.Close() })
	var mu sync.Mutex
	kv := map[string][]byte{}
	ttls := map[string]string{}
	failSet := false
	go func() {
		for {
			c, err := ln.Accept()
			if err != nil {
				return
			}
			go func(conn net.Conn) {
				defer func() { _ = conn.Close() }()
				r := bufio.NewReader(conn)
				for {
					line, err := r.ReadString('\n')
					if err != nil {
						return
					}
					var n int
					if _, err := fmt.Sscanf(strings.TrimSpace(line), "*%d", &n); err != nil {
						return
					}
					cmd := make([]string, n)
					for i := range n {
						hdr, err := r.ReadString('\n')
						if err != nil {
							return
						}
						var sz int
						if _, err := fmt.Sscanf(strings.TrimSpace(hdr), "$%d", &sz); err != nil {
							return
						}
						buf := make([]byte, sz+2)
						if _, err := r.Read(buf); err != nil {
							return
						}
						cmd[i] = string(buf[:sz])
					}
					switch strings.ToUpper(cmd[0]) {
					case "SET":
						mu.Lock()
						fail := failSet
						if !fail {
							kv[cmd[1]] = []byte(cmd[2])
							if len(cmd) >= 5 && strings.EqualFold(cmd[3], "PX") {
								ttls[cmd[1]] = cmd[4]
							}
						}
						mu.Unlock()
						if fail {
							_, _ = conn.Write([]byte("-ERR injected\r\n"))
						} else {
							_, _ = conn.Write([]byte("+OK\r\n"))
						}
					case "GET":
						mu.Lock()
						b, ok := kv[cmd[1]]
						mu.Unlock()
						if !ok {
							_, _ = conn.Write([]byte("$-1\r\n"))
						} else {
							_, _ = fmt.Fprintf(conn, "$%d\r\n%s\r\n", len(b), b)
						}
					case "DEL":
						mu.Lock()
						delete(kv, cmd[1])
						mu.Unlock()
						_, _ = conn.Write([]byte(":1\r\n"))
					default:
						_, _ = conn.Write([]byte("+OK\r\n"))
					}
				}
			}(c)
		}
	}()

	client, err := garnet.New("redis://" + ln.Addr().String())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = client.Close() })
	fb := &expiryMemorySessionStore{
		memorySessionStore: memorySessionStore{data: map[string][]byte{"tok-short": []byte("short-lived")}},
		expiry:             time.Now().Add(15 * time.Second),
	}
	store := wrapSessionStoreWithGarnet(client, fb)
	ctx := context.Background()

	got, ok, err := store.FindCtx(ctx, "tok-short")
	if err != nil || !ok || string(got) != "short-lived" {
		t.Fatalf("find short: ok=%v got=%q err=%v", ok, got, err)
	}
	mu.Lock()
	px := ttls[garnetSessionPrefix+"tok-short"]
	mu.Unlock()
	var pxMs int64
	if _, err := fmt.Sscanf(px, "%d", &pxMs); err != nil || pxMs <= 0 || pxMs > 16000 {
		t.Fatalf("expected TTL capped near 15s, got PX=%q", px)
	}

	// Simulate CommitCtx Put failure when stale bytes already exist in Garnet.
	mu.Lock()
	kv[garnetSessionPrefix+"tok-stale"] = []byte("old-bytes")
	failSet = true
	mu.Unlock()
	if err := store.CommitCtx(ctx, "tok-stale", []byte("new-bytes"), time.Now().Add(time.Minute)); err != nil {
		t.Fatalf("commit should still succeed when fallback succeeds: %v", err)
	}
	mu.Lock()
	_, stillCached := kv[garnetSessionPrefix+"tok-stale"]
	mu.Unlock()
	if stillCached {
		t.Fatal("expected stale Garnet key to be evicted after CommitCtx Put failure")
	}
}

func TestGarnetSessionStoreWriteThroughAndFallback(t *testing.T) {
	t.Parallel()
	fb := &memorySessionStore{data: map[string][]byte{}}
	client, err := garnet.New(startFakeGarnet(t))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = client.Close() })
	store := wrapSessionStoreWithGarnet(client, fb)
	ctx := context.Background()

	if err := store.CommitCtx(ctx, "tok-1", []byte("session-bytes"), time.Now().Add(time.Minute)); err != nil {
		t.Fatalf("commit: %v", err)
	}
	got, ok, err := store.FindCtx(ctx, "tok-1")
	if err != nil || !ok || string(got) != "session-bytes" {
		t.Fatalf("find hit: ok=%v got=%q err=%v", ok, got, err)
	}
	if fb.finds != 0 {
		t.Fatalf("expected cache hit without hitting fallback, got %d finds", fb.finds)
	}
	if err := store.DeleteCtx(ctx, "tok-1"); err != nil {
		t.Fatalf("delete: %v", err)
	}
	if _, ok, _ := store.FindCtx(ctx, "tok-1"); ok {
		t.Fatal("expected deleted session to be absent")
	}
	if fb.finds != 1 {
		t.Fatalf("expected fallback lookup after delete, got %d", fb.finds)
	}
}
