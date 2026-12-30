package hub

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/coder/websocket"

	"github.com/LinearBits/linear-bits/realtime/ws"
)

// dialRealPeer performs a real RFC 6455 handshake using the actual
// coder/websocket client, returning the server-side *ws.Conn (what Client
// wraps) alongside the client-side *websocket.Conn. Unlike upgradeTestConn's
// hand-rolled frames, a real client library auto-responds to ping frames
// with pongs whenever something is actively calling Read — which is exactly
// what these tests need to simulate a peer that is alive at the protocol
// level but sends no application data.
func dialRealPeer(t *testing.T) (*ws.Conn, *websocket.Conn) {
	t.Helper()

	connCh := make(chan *ws.Conn, 1)
	ts := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		conn, err := ws.Upgrade(w, r)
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

	select {
	case conn := <-connCh:
		return conn, client
	case <-time.After(2 * time.Second):
		t.Fatal("server never completed the upgrade")
		return nil, nil
	}
}

// shrinkLivenessWindow temporarily replaces the package's ping/pong timing
// vars with test-scaled values so these tests can exercise writePump's
// staleness logic without real multi-second sleeps, restoring the
// production values on cleanup. Safe because hub's tests never run in
// parallel (no t.Parallel() in this package) and every caller stops its
// writePump goroutine via runWritePump's returned func — with defer, not
// t.Cleanup — before this func's own t.Cleanup restores the vars; otherwise
// a still-running pump reading pingPeriod/pongWait on its next tick would
// race the restore.
func shrinkLivenessWindow(t *testing.T, ping, wait time.Duration) {
	t.Helper()
	origPing, origWait := pingPeriodNanos.Load(), pongWaitNanos.Load()
	pingPeriodNanos.Store(int64(ping))
	pongWaitNanos.Store(int64(wait))
	t.Cleanup(func() {
		pingPeriodNanos.Store(origPing)
		pongWaitNanos.Store(origWait)
	})
}

// runWritePump starts c's write pump on its own goroutine and returns a stop
// function that closes the client and blocks until the pump has actually
// exited. Callers must `defer` the returned func (not t.Cleanup it) so it
// runs before shrinkLivenessWindow's t.Cleanup restores pingPeriod/pongWait.
func runWritePump(c *Client) func() {
	done := make(chan struct{})
	go func() {
		defer close(done)
		c.writePump()
	}()
	return func() {
		c.close()
		<-done
	}
}

// TestWritePumpSurvivesIdleAppDataAsLongAsPeerPongs pins the regression this
// fix addresses: Conn.readCtx used to hand every ReadMessage call a fresh
// keepalive-duration deadline that pong frames serviced internally by
// coder/websocket could NOT extend, so a peer that faithfully ponged but sent
// no application data for longer than that window was disconnected anyway —
// roughly once a minute for any idle participant. Liveness is now judged by
// pong receipt (ws.Conn.LastPong) independent of application traffic, so a
// silent-but-ponging peer must survive many multiples of pongWait.
func TestWritePumpSurvivesIdleAppDataAsLongAsPeerPongs(t *testing.T) {
	shrinkLivenessWindow(t, 25*time.Millisecond, 250*time.Millisecond)

	conn, client := dialRealPeer(t)
	c := newClient(conn, "Idle")
	stop := runWritePump(c)
	defer stop()

	// A concurrent reader on each side is required for any of this to work:
	// coder/websocket only services (and, on the client, auto-answers)
	// control frames while something is actively blocked in Read, and only a
	// Read that observes an incoming pong can unblock Ping's wait for it or
	// fire OnPongReceived — exactly mirroring readPump running alongside
	// writePump in production. Neither loop ever receives application data,
	// so both simply block until the connection closes.
	go func() {
		for {
			if _, _, err := conn.ReadMessage(); err != nil {
				return
			}
		}
	}()
	go func() {
		for {
			if _, _, err := client.Read(t.Context()); err != nil {
				return
			}
		}
	}()

	time.Sleep(10 * pongWait()) // several multiples of the (shrunk) stale window

	select {
	case <-c.closed:
		t.Fatal("client was disconnected despite the peer faithfully ponging with no application data")
	default:
	}
}

// TestWritePumpClosesPeerThatStopsPonging is the flip side of the survive
// test above: a peer that never pongs at all must be closed once pongWait
// has elapsed. pongWait is deliberately configured smaller than pingPeriod
// so the LastPong staleness check fires on writePump's very first tick,
// before any Ping call — exercising that check directly rather than
// incidentally relying on Ping's own separate wait-for-pong timeout.
func TestWritePumpClosesPeerThatStopsPonging(t *testing.T) {
	shrinkLivenessWindow(t, 150*time.Millisecond, 50*time.Millisecond)

	conn, _ := dialRealPeer(t)
	c := newClient(conn, "Stale")
	stop := runWritePump(c)
	defer stop()

	select {
	case <-c.closed:
	case <-time.After(2 * time.Second):
		t.Fatal("writePump did not close a peer that stopped ponging")
	}
}
