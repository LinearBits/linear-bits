package garnet

import (
	"bufio"
	"context"
	"errors"
	"fmt"
	"net"
	"strings"
	"sync"
	"testing"
	"time"
)

func TestParseURL(t *testing.T) {
	t.Parallel()
	if _, ok, err := ParseURL(""); err != nil || ok {
		t.Fatalf("empty: ok=%v err=%v", ok, err)
	}
	ep, ok, err := ParseURL("redis://:pw%21@garnet.internal:6380/2")
	if err != nil || !ok {
		t.Fatalf("valid: ok=%v err=%v", ok, err)
	}
	if ep.Addr != "garnet.internal:6380" || ep.Password != "pw!" || ep.DB != 2 || ep.TLS {
		t.Fatalf("unexpected endpoint: %+v", ep)
	}
	if _, _, err := ParseURL("http://localhost:6379"); err == nil {
		t.Fatal("expected error for http scheme")
	}
}

func TestClientRoundTripAndPubSub(t *testing.T) {
	t.Parallel()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = ln.Close() })

	var mu sync.Mutex
	kv := map[string][]byte{}
	subs := map[string][]net.Conn{}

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
					val, err := readResp(r)
					if err != nil {
						return
					}
					arr, ok := val.([]any)
					if !ok || len(arr) == 0 {
						continue
					}
					cmd := make([]string, len(arr))
					for i, item := range arr {
						cmd[i] = string(item.([]byte))
					}
					switch strings.ToUpper(cmd[0]) {
					case "AUTH":
						_, _ = conn.Write([]byte("+OK\r\n"))
					case "PING":
						_, _ = conn.Write([]byte("+PONG\r\n"))
					case "SET":
						mu.Lock()
						nx := len(cmd) > 3 && strings.ToUpper(cmd[3]) == "NX"
						if _, exists := kv[cmd[1]]; nx && exists {
							mu.Unlock()
							_, _ = conn.Write([]byte("$-1\r\n"))
							continue
						}
						kv[cmd[1]] = []byte(cmd[2])
						mu.Unlock()
						_, _ = conn.Write([]byte("+OK\r\n"))
					case "GET":
						mu.Lock()
						b, exists := kv[cmd[1]]
						mu.Unlock()
						if !exists {
							_, _ = conn.Write([]byte("$-1\r\n"))
						} else {
							_, _ = fmt.Fprintf(conn, "$%d\r\n%s\r\n", len(b), b)
						}
					case "DEL":
						mu.Lock()
						delete(kv, cmd[1])
						mu.Unlock()
						_, _ = conn.Write([]byte(":1\r\n"))
					case "INCR":
						mu.Lock()
						n := 1
						if prev, exists := kv[cmd[1]]; exists {
							_, _ = fmt.Sscanf(string(prev), "%d", &n)
							n++
						}
						kv[cmd[1]] = []byte(fmt.Sprintf("%d", n))
						mu.Unlock()
						_, _ = fmt.Fprintf(conn, ":%d\r\n", n)
					case "PEXPIRE":
						_, _ = conn.Write([]byte(":1\r\n"))
					case "SUBSCRIBE":
						mu.Lock()
						subs[cmd[1]] = append(subs[cmd[1]], conn)
						mu.Unlock()
						_, _ = fmt.Fprintf(conn, "*3\r\n$9\r\nsubscribe\r\n$%d\r\n%s\r\n:1\r\n", len(cmd[1]), cmd[1])
					case "PUBLISH":
						mu.Lock()
						peers := append([]net.Conn(nil), subs[cmd[1]]...)
						mu.Unlock()
						for _, p := range peers {
							_, _ = fmt.Fprintf(p, "*3\r\n$7\r\nmessage\r\n$%d\r\n%s\r\n$%d\r\n%s\r\n", len(cmd[1]), cmd[1], len(cmd[2]), cmd[2])
						}
						_, _ = fmt.Fprintf(conn, ":%d\r\n", len(peers))
					}
				}
			}(c)
		}
	}()

	client, err := New("redis://:secret@" + ln.Addr().String())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = client.Close() })
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	if err := client.Ping(ctx); err != nil {
		t.Fatalf("ping: %v", err)
	}
	if err := client.Put(ctx, "k", []byte("v"), time.Minute); err != nil {
		t.Fatalf("set: %v", err)
	}
	got, err := client.Get(ctx, "k")
	if err != nil || string(got) != "v" {
		t.Fatalf("get: %q %v", got, err)
	}
	ok, err := client.PutNX(ctx, "k", []byte("v2"), time.Minute)
	if err != nil || ok {
		t.Fatalf("setnx existing: ok=%v err=%v", ok, err)
	}
	ok, err = client.PutNX(ctx, "nx", []byte("1"), time.Minute)
	if err != nil || !ok {
		t.Fatalf("setnx fresh: ok=%v err=%v", ok, err)
	}
	if n, err := client.IncrWindow(ctx, "rl:1", time.Minute); err != nil || n != 1 {
		t.Fatalf("incr: %d %v", n, err)
	}
	if err := client.Del(ctx, "k"); err != nil {
		t.Fatalf("del: %v", err)
	}
	if _, err := client.Get(ctx, "k"); !errors.Is(err, ErrNil) {
		t.Fatalf("expected ErrNil, got %v", err)
	}

	gotMsg := make(chan string, 1)
	subCtx, cancelSub := context.WithCancel(ctx)
	defer cancelSub()
	go func() {
		_ = client.Subscribe(subCtx, "hub:room", func(b []byte) { gotMsg <- string(b) })
	}()
	time.Sleep(50 * time.Millisecond)
	if err := client.Publish(ctx, "hub:room", []byte("hello")); err != nil {
		t.Fatalf("publish: %v", err)
	}
	select {
	case msg := <-gotMsg:
		if msg != "hello" {
			t.Fatalf("unexpected msg %q", msg)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("timed out waiting for pubsub message")
	}
}
