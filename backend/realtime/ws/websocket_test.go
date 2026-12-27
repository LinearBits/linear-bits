package ws

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/coder/websocket"
)

func TestUpgradeAndRoundTrip(t *testing.T) {
	connCh := make(chan *Conn, 1)
	ts := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		conn, err := Upgrade(w, r)
		if err != nil {
			return
		}
		connCh <- conn
	}))
	t.Cleanup(ts.Close)

	ctx := t.Context()
	client, _, err := websocket.Dial(ctx, ts.URL, nil)
	if err != nil {
		t.Fatalf("dial: %v", err)
	}
	t.Cleanup(func() { client.Close(websocket.StatusNormalClosure, "") })

	select {
	case conn := <-connCh:
		if err := conn.WriteText([]byte("hello 💍")); err != nil {
			t.Fatalf("WriteText: %v", err)
		}
		_, data, err := client.Read(ctx)
		if err != nil {
			t.Fatalf("client read: %v", err)
		}
		if string(data) != "hello 💍" {
			t.Fatalf("payload = %q", string(data))
		}
	case <-time.After(2 * time.Second):
		t.Fatal("server never completed the upgrade")
	}
}

func TestReadMessageReturnsErrClosed(t *testing.T) {
	connCh := make(chan *Conn, 1)
	ts := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		conn, err := Upgrade(w, r)
		if err != nil {
			return
		}
		connCh <- conn
	}))
	t.Cleanup(ts.Close)

	ctx := t.Context()
	client, _, err := websocket.Dial(ctx, ts.URL, nil)
	if err != nil {
		t.Fatalf("dial: %v", err)
	}

	select {
	case conn := <-connCh:
		client.Close(websocket.StatusNormalClosure, "")
		_, _, err := conn.ReadMessage()
		if !errors.Is(err, ErrClosed) {
			t.Fatalf("err = %v, want ErrClosed", err)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("server never completed the upgrade")
	}
}
