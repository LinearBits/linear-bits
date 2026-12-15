package ws

import (
	"context"
	"net"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/coder/websocket"
)

func TestStringAddr(t *testing.T) {
	addr := stringAddr("127.0.0.1:4321")
	if got := addr.Network(); got != "tcp" {
		t.Fatalf("Network() = %q, want tcp", got)
	}
	if got := addr.String(); got != "127.0.0.1:4321" {
		t.Fatalf("String() = %q, want 127.0.0.1:4321", got)
	}
}

func TestConnWriteDeadlineMethod(t *testing.T) {
	conn := &Conn{}
	writeDeadline := time.Now().Add(3 * time.Second)
	if err := conn.SetWriteDeadline(writeDeadline); err != nil {
		t.Fatalf("SetWriteDeadline() error = %v", err)
	}
	if !conn.writeDeadline.Equal(writeDeadline) {
		t.Fatalf("writeDeadline = %v, want %v", conn.writeDeadline, writeDeadline)
	}
}

func TestConnLastPongIsSeededAtZeroValue(t *testing.T) {
	// A zero-value Conn (never through Upgrade) reports the epoch rather than
	// panicking or blocking — LastPong is a plain atomic read.
	conn := &Conn{}
	if got := conn.LastPong(); !got.Equal(time.Unix(0, 0)) {
		t.Fatalf("LastPong() = %v, want epoch", got)
	}
}

func TestConnReadSurvivesPongsBeyondSafetyNet(t *testing.T) {
	// This is the crux of the fix: coder/websocket services a pong frame
	// internally during a blocked Read, without that Read call returning.
	// LastPong must reflect the pong immediately, even though ReadMessage is
	// still blocked waiting for an application message that never comes.
	connCh := make(chan *Conn, 1)
	ts := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		conn, err := Upgrade(w, r)
		if err != nil {
			return
		}
		connCh <- conn
	}))
	t.Cleanup(ts.Close)

	client, _, err := websocket.Dial(t.Context(), ts.URL, nil)
	if err != nil {
		t.Fatalf("dial: %v", err)
	}
	t.Cleanup(func() { _ = client.CloseNow() })

	var conn *Conn
	select {
	case conn = <-connCh:
	case <-time.After(2 * time.Second):
		t.Fatal("server never completed the upgrade")
	}
	// The loop below spans four safety windows; every received pong must renew
	// the blocked read or the old fixed-deadline behavior will fail this test.
	conn.readSafetyNet = 100 * time.Millisecond
	before := conn.LastPong()

	// The client must be actively reading for the library to service (and
	// auto-pong) the server's ping below — exactly like a real browser tab.
	readCtx, cancelRead := context.WithCancel(context.Background())
	t.Cleanup(cancelRead)
	go func() {
		for {
			if _, _, err := client.Read(readCtx); err != nil {
				return
			}
		}
	}()

	readDone := make(chan struct{})
	go func() {
		defer close(readDone)
		_, _, _ = conn.ReadMessage() // blocks until the test closes the client
	}()

	deadline := time.Now().Add(4 * conn.readSafetyNet)
	for time.Now().Before(deadline) {
		if err := conn.Ping(); err != nil {
			t.Fatalf("server Ping() error = %v", err)
		}
		select {
		case <-readDone:
			t.Fatal("ReadMessage returned despite continued pong traffic")
		default:
		}
		time.Sleep(conn.readSafetyNet / 5)
	}
	if !conn.LastPong().After(before) {
		t.Fatal("LastPong was not updated after the peer's pongs")
	}

	select {
	case <-readDone:
		t.Fatal("ReadMessage returned on a pong alone; it should still be blocked")
	default:
	}

	cancelRead()
	_ = client.CloseNow()
	<-readDone
}

func TestConnRemoteAddr(t *testing.T) {
	want := stringAddr("192.0.2.1:8080")
	if got := (&Conn{remote: want}).RemoteAddr(); got != want {
		t.Fatalf("RemoteAddr() = %v, want %v", got, want)
	}

	got := (&Conn{}).RemoteAddr()
	if _, ok := got.(*net.TCPAddr); !ok {
		t.Fatalf("RemoteAddr() type = %T, want *net.TCPAddr", got)
	}
}

func TestConnPingAndClose(t *testing.T) {
	server, client := newWebsocketPair(t)
	server.conn.CloseRead(t.Context())
	client.CloseRead(t.Context())

	if err := server.SetWriteDeadline(time.Now().Add(5 * time.Second)); err != nil {
		t.Fatalf("SetWriteDeadline() error = %v", err)
	}
	if err := server.Ping(); err != nil {
		t.Fatalf("Ping() error = %v", err)
	}
	if err := server.Close(); err != nil {
		t.Fatalf("Close() error = %v", err)
	}
}

func newWebsocketPair(t *testing.T) (*Conn, *websocket.Conn) {
	t.Helper()

	accepted := make(chan *websocket.Conn, 1)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		conn, err := websocket.Accept(w, r, nil)
		if err != nil {
			return
		}
		accepted <- conn
	}))
	t.Cleanup(server.Close)

	client, _, err := websocket.Dial(t.Context(), server.URL, nil)
	if err != nil {
		t.Fatalf("websocket.Dial() error = %v", err)
	}

	select {
	case conn := <-accepted:
		wrapped := &Conn{conn: conn}
		t.Cleanup(func() {
			_ = wrapped.conn.CloseNow()
			_ = client.CloseNow()
		})
		return wrapped, client
	case <-time.After(2 * time.Second):
		_ = client.CloseNow()
		t.Fatal("server did not accept the websocket connection")
		return nil, nil
	}
}
