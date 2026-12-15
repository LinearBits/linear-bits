package hub

import (
	"net"
	"strings"
	"testing"
	"time"

	"golang.org/x/time/rate"
)

func writeClientTextFrame(t *testing.T, conn net.Conn, payload string) {
	t.Helper()
	data := []byte(payload)
	if len(data) > 125 {
		t.Fatalf("test payload is too large for a short WebSocket frame: %d", len(data))
	}

	mask := [4]byte{0x12, 0x34, 0x56, 0x78}
	frame := make([]byte, 6+len(data))
	frame[0] = 0x81
	frame[1] = 0x80 | byte(len(data))
	copy(frame[2:6], mask[:])
	for i, b := range data {
		frame[6+i] = b ^ mask[i%len(mask)]
	}

	if err := conn.SetWriteDeadline(time.Now().Add(time.Second)); err != nil {
		t.Fatalf("set write deadline: %v", err)
	}
	if _, err := conn.Write(frame); err != nil {
		t.Fatalf("write WebSocket frame: %v", err)
	}
}

func waitForReadPump(t *testing.T, done <-chan struct{}) {
	t.Helper()
	select {
	case <-done:
	case <-time.After(2 * time.Second):
		t.Fatal("readPump did not stop after the peer disconnected")
	}
}

func TestClientIdentityAndRoleAccessors(t *testing.T) {
	conn, raw := upgradeTestConn(t)
	c := newClient(conn, "Ada")

	if id := c.ID(); !strings.HasPrefix(id, "c") || len(id) == 1 {
		t.Fatalf("ID() = %q, want generated client ID", id)
	}
	if got := c.Name(); got != "Ada" {
		t.Fatalf("Name() = %q, want Ada", got)
	}
	if got := c.Role(); got != "" {
		t.Fatalf("initial Role() = %q, want empty", got)
	}
	c.SetRole(RoleHost)
	if got := c.Role(); got != RoleHost {
		t.Fatalf("Role() after SetRole = %q, want %q", got, RoleHost)
	}

	_ = raw.Close()
	c.close()
}

func TestReadPumpDispatchesSupportedMessagesAndIgnoresInvalidInput(t *testing.T) {
	conn, raw := upgradeTestConn(t)
	c := newClient(conn, "Sender")
	peer := &rec{id: "peer", name: "Peer"}
	h := New()
	if _, ok := h.Join("ROOM", c, "sender-pid"); !ok {
		t.Fatal("sender join failed")
	}
	if _, ok := h.Join("ROOM", peer, "peer-pid"); !ok {
		t.Fatal("peer join failed")
	}

	done := make(chan struct{})
	go func() {
		c.readPump(h, "ROOM")
		close(done)
	}()

	writeClientTextFrame(t, raw, `not-json`)
	writeClientTextFrame(t, raw, `{"t":"relay","d":{"move":1}}`)
	writeClientTextFrame(t, raw, `{"t":"state","d":{"board":[1]}}`)
	writeClientTextFrame(t, raw, `{"t":"seat","d":"invalid"}`)
	writeClientTextFrame(t, raw, `{"t":"ping"}`)
	writeClientTextFrame(t, raw, `{"t":"unknown"}`)
	writeClientTextFrame(t, raw, `{"t":"seat","d":{"want":"spectator"}}`)
	_ = raw.Close()
	waitForReadPump(t, done)

	if peer.lastOfType(typeRelay) == nil {
		t.Fatal("relay message was not dispatched")
	}
	if peer.lastOfType(typeState) == nil {
		t.Fatal("state message was not dispatched")
	}
	if got := c.Role(); got != RoleSpectator {
		t.Fatalf("role after seat message = %q, want %q", got, RoleSpectator)
	}
	c.close()
}

func TestReadPumpThrottlesMessagesBeyondLimiter(t *testing.T) {
	conn, raw := upgradeTestConn(t)
	c := newClient(conn, "Sender")
	c.limiter = rate.NewLimiter(0, 0)
	peer := &rec{id: "peer", name: "Peer"}
	h := New()
	h.Join("ROOM", c, "")
	h.Join("ROOM", peer, "")

	done := make(chan struct{})
	go func() {
		c.readPump(h, "ROOM")
		close(done)
	}()
	writeClientTextFrame(t, raw, `{"t":"relay","d":{"move":2}}`)
	_ = raw.Close()
	waitForReadPump(t, done)

	if peer.lastOfType(typeRelay) != nil {
		t.Fatal("rate-limited relay message was dispatched")
	}
	c.close()
}

// A host streaming presence spends the relay budget; its state frames (the
// lock, the end of an interview) must still land.
func TestReadPumpKeepsStateOffTheRelayBudget(t *testing.T) {
	conn, raw := upgradeTestConn(t)
	c := newClient(conn, "Host")
	c.limiter = rate.NewLimiter(0, 0)
	peer := &rec{id: "peer", name: "Peer"}
	h := New()
	h.Join("ROOM", c, "")
	h.Join("ROOM", peer, "")

	done := make(chan struct{})
	go func() {
		c.readPump(h, "ROOM")
		close(done)
	}()
	writeClientTextFrame(t, raw, `{"t":"relay","d":{"cursor":1}}`)
	writeClientTextFrame(t, raw, `{"t":"state","d":{"locked":true}}`)
	_ = raw.Close()
	waitForReadPump(t, done)

	if peer.lastOfType(typeRelay) != nil {
		t.Fatal("relay past its budget was dispatched")
	}
	if peer.lastOfType(typeState) == nil {
		t.Fatal("state frame was dropped with the relay budget spent")
	}
	c.close()
}

func TestReadPumpRefusesARelayDressedAsState(t *testing.T) {
	conn, raw := upgradeTestConn(t)
	c := newClient(conn, "Sender")
	c.limiter = rate.NewLimiter(0, 0)
	peer := &rec{id: "peer", name: "Peer"}
	h := New()
	h.Join("ROOM", c, "")
	h.Join("ROOM", peer, "")

	done := make(chan struct{})
	go func() {
		c.readPump(h, "ROOM")
		close(done)
	}()
	writeClientTextFrame(t, raw, `{"t":"state","t":"relay","d":{"move":3}}`)
	_ = raw.Close()
	waitForReadPump(t, done)

	if peer.lastOfType(typeRelay) != nil {
		t.Fatal("a relay frame spent the state budget")
	}
	c.close()
}

func TestServeLifecycle(t *testing.T) {
	t.Run("joined client leaves after disconnect", func(t *testing.T) {
		conn, raw := upgradeTestConn(t)
		h := New()
		done := make(chan struct{})
		go func() {
			Serve(h, conn, "ROOM", "Ada", "pid-ada", JoinOptions{})
			close(done)
		}()

		deadline := time.Now().Add(2 * time.Second)
		for h.RoomCount() == 0 && time.Now().Before(deadline) {
			time.Sleep(time.Millisecond)
		}
		if got := h.RoomCount(); got != 1 {
			t.Fatalf("RoomCount during Serve = %d, want 1", got)
		}

		_ = raw.Close()
		select {
		case <-done:
		case <-time.After(2 * time.Second):
			t.Fatal("Serve did not return after disconnect")
		}
		if got := h.RoomCount(); got != 0 {
			t.Fatalf("RoomCount after Serve = %d, want 0", got)
		}
	})

	t.Run("rejected client is closed", func(t *testing.T) {
		conn, raw := upgradeTestConn(t)
		h := NewWithMaxRooms(1)
		if _, ok := h.Join("OCCUPIED", &rec{id: "host"}, ""); !ok {
			t.Fatal("fixture room join failed")
		}

		done := make(chan struct{})
		go func() {
			Serve(h, conn, "SECOND", "Ada", "pid-ada", JoinOptions{})
			close(done)
		}()
		if err := raw.SetReadDeadline(time.Now().Add(2 * time.Second)); err != nil {
			t.Fatalf("set read deadline: %v", err)
		}
		if _, err := raw.Read(make([]byte, 1)); err != nil {
			t.Fatalf("read rejection frame: %v", err)
		}
		_ = raw.Close()
		select {
		case <-done:
		case <-time.After(2 * time.Second):
			t.Fatal("Serve did not return after join rejection")
		}
		if got := h.RoomCount(); got != 1 {
			t.Fatalf("RoomCount after rejected Serve = %d, want 1", got)
		}
	})
}
