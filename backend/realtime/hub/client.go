package hub

import (
	"bytes"
	"encoding/json"
	"log/slog"
	"runtime/debug"
	"strconv"
	"sync"
	"sync/atomic"
	"time"

	"golang.org/x/time/rate"

	"github.com/LinearBits/linear-bits/realtime/ws"
)

const (
	sendBuffer = 32
	// The slot cap alone can retain 32 near-1 MiB messages for a stalled peer.
	maxQueuedSendBytes = 4 << 20
	writeWait          = 10 * time.Second

	// Inbound application-message throttling, independent of the /ws upgrade
	// rate limiter: it bounds how fast one already-connected peer can make the
	// hub do relay/state work after the handshake.
	msgRateLimit = 20.0 // sustained messages per second
	msgBurst     = 40.0 // burst allowance above the sustained rate
	// Presence (cursors, viewports, drags) has its own budget. Sharing one
	// with edits, a guest dragging panels while typing went over it and the
	// limiter dropped its edit patches with no word to anyone, so its board
	// silently diverged. Presence is superseded by the next frame, so it is
	// dropped quietly; an edit that is dropped is answered with "throttled".
	presenceRateLimit = 40.0
	presenceBurst     = 80.0
	// frameRateLimit is the ceiling on frames of any kind, checked before a
	// frame is decoded. Honest clients stay far under it.
	frameRateLimit = 100.0
	frameBurst     = 200.0
	// A sender's relay bytes, whatever the frame count: a full-size relay
	// frame twice a second at most, sustained.
	relayBytesPerSec  = maxRelayBytes
	relayBurstBytes   = 2 * maxRelayBytes
	maxRelayFrameSize = maxRelayBytes + 4<<10
	maxControlFrame   = 1 << 10
	noticeInterval    = time.Second
)

// stateFramePrefix is how every client encodes a state frame. State has its
// own budget: it is the room's retained truth (an interview's lock, its end,
// the host's share policy), and a host streaming cursor and view presence
// through the shared budget had its state frames dropped at random — guests
// never heard the lock or the end. Sniffing the prefix keeps the limiter in
// front of JSON decoding; a frame that spends the state budget must still
// decode as state.
var stateFramePrefix = []byte(`{"t":"state"`)

// pingPeriod and pongWait govern writePump's liveness ticker: every
// pingPeriod it sends a ping, and — independent of that send — closes the
// connection if no pong has arrived within the last pongWait (see writePump
// and ws.Conn.LastPong). They are atomics rather than consts solely so tests
// can shrink them and exercise that timing without real multi-second sleeps.
// A pump can still be in its select when the next test restores the defaults,
// so the load and store have to be atomic.
var (
	pingPeriodNanos atomic.Int64
	pongWaitNanos   atomic.Int64
)

func init() {
	pingPeriodNanos.Store(int64(25 * time.Second))
	pongWaitNanos.Store(int64(60 * time.Second))
}

func pingPeriod() time.Duration { return time.Duration(pingPeriodNanos.Load()) }
func pongWait() time.Duration   { return time.Duration(pongWaitNanos.Load()) }

var clientSeq atomic.Uint64

// Client bridges one WebSocket connection to the hub. It satisfies Sender: the
// hub enqueues outbound messages via Send, which the write pump drains to the
// socket. Inbound frames are decoded by the read pump and dispatched to the hub.
type Client struct {
	cid          string
	name         string
	conn         *ws.Conn
	out          chan []byte
	flush        chan chan struct{}
	closed       chan struct{}
	once         sync.Once
	limiter      *rate.Limiter
	stateLimiter *rate.Limiter
	presence     *rate.Limiter
	frames       *rate.Limiter
	relayBytes   *rate.Limiter
	// lastNotice paces what the sender is told about its dropped frames.
	// Only the read pump touches it.
	lastNotice     time.Time
	pinging        atomic.Bool
	queuedBytes    atomic.Int64
	closeRequested atomic.Bool

	// role is only ever read or written while the owning room holds its lock
	// (room.join / room.setSeat set it, peer lists read it), so — like
	// room.players/pids/state — it needs no dedicated mutex of its own.
	role Role
}

func newClient(conn *ws.Conn, name string) *Client {
	if name == "" {
		name = "Player"
	}
	return &Client{
		cid:          "c" + strconv.FormatUint(clientSeq.Add(1), 10),
		name:         name,
		conn:         conn,
		out:          make(chan []byte, sendBuffer),
		flush:        make(chan chan struct{}),
		closed:       make(chan struct{}),
		limiter:      rate.NewLimiter(rate.Limit(msgRateLimit), int(msgBurst)),
		stateLimiter: rate.NewLimiter(rate.Limit(msgRateLimit), int(msgBurst)),
		presence:     rate.NewLimiter(rate.Limit(presenceRateLimit), int(presenceBurst)),
		frames:       rate.NewLimiter(rate.Limit(frameRateLimit), int(frameBurst)),
		relayBytes:   rate.NewLimiter(rate.Limit(relayBytesPerSec), relayBurstBytes),
	}
}

// notify tells the sender why its frame went nowhere, at most once per
// noticeInterval. Only the read pump calls it.
func (c *Client) notify(reason string) {
	now := time.Now()
	if now.Sub(c.lastNotice) < noticeInterval {
		return
	}
	c.lastNotice = now
	c.Send(msgError(reason))
}

// --- Sender implementation ---

func (c *Client) ID() string     { return c.cid }
func (c *Client) Name() string   { return c.name }
func (c *Client) Role() Role     { return c.role }
func (c *Client) SetRole(r Role) { c.role = r }

// Send enqueues a message without blocking. A client that cannot keep up with
// the buffer is dropped — for a two-player game, a wedged peer is better closed
// than allowed to stall the other side.
func (c *Client) Send(payload []byte) {
	size := int64(len(payload))
	if c.queuedBytes.Add(size) > maxQueuedSendBytes {
		c.queuedBytes.Add(-size)
		c.Close()
		return
	}
	select {
	case <-c.closed:
		c.queuedBytes.Add(-size)
	case c.out <- payload:
	default:
		c.queuedBytes.Add(-size)
		c.Close()
	}
}

// closeFlushWait bounds how long Close lets what is already queued reach the
// socket before it tears the connection down.
const closeFlushWait = 250 * time.Millisecond

// Close disconnects the client. It is safe to call from a hub-locked critical
// section: the actual socket teardown runs off this goroutine, since
// Conn.Close can block for up to ~2s writing a close frame to a wedged peer
// and must never stall the caller (e.g. Hub.Join evicting a stale reconnect,
// or another room's unrelated broadcast).
//
// What the hub queued just before closing is written first, for at most
// closeFlushWait. The hub's reasons for closing a connection ("replaced-by-
// reconnect", "kicked") are ordinary messages sent a moment earlier; closing
// straight away raced them with the close frame, so an evicted or kicked client
// could see only an anonymous close and not know it must not reconnect.
func recoverHubPanic(name string) {
	if r := recover(); r != nil {
		slog.Error("realtime/hub: recovered goroutine panic", "goroutine", name, "panic", r, "stack", string(debug.Stack()))
	}
}

func (c *Client) Close() {
	if !c.closeRequested.CompareAndSwap(false, true) {
		return
	}
	go func() {
		defer recoverHubPanic("client.close")
		c.drainOutbound(closeFlushWait)
		c.close()
	}()
}

func (c *Client) close() {
	c.once.Do(func() {
		c.closeRequested.Store(true)
		close(c.closed)
		c.conn.Close()
	})
}

func (c *Client) writeQueued(msg []byte) error {
	_ = c.conn.SetWriteDeadline(time.Now().Add(writeWait))
	err := c.conn.WriteText(msg)
	c.queuedBytes.Add(-int64(len(msg)))
	return err
}

// drainOutbound blocks until every message enqueued so far has actually been
// written to the socket by the write pump (not merely dequeued), or until
// timeout elapses / the connection closes. It hands the write pump a private
// ack channel via c.flush rather than polling len(c.out), which — unlike
// polling — cannot race ahead of an in-flight write that has been dequeued but
// not yet sent.
func (c *Client) drainOutbound(timeout time.Duration) {
	timer := time.NewTimer(timeout)
	defer timer.Stop()

	ack := make(chan struct{})
	select {
	case c.flush <- ack:
	case <-c.closed:
		return
	case <-timer.C:
		return
	}
	select {
	case <-ack:
	case <-c.closed:
	case <-timer.C:
	}
}

// Serve runs the full lifecycle for a connection: join the room, pump messages
// until the socket dies, then leave. It blocks until the connection ends. The
// pid is a stable per-player id used to reclaim a slot across reconnects; opts
// carries the requested capacity and whether to join as a spectator.
func Serve(h *Hub, conn *ws.Conn, code, name, pid string, opts JoinOptions) {
	if !h.trackServe() {
		c := newClient(conn, name)
		c.Send(msgError("server-closing"))
		c.drainOutbound(100 * time.Millisecond)
		c.close()
		return
	}
	defer h.doneServe()
	c := newClient(conn, name)
	writeDone := make(chan struct{})
	go func() {
		defer close(writeDone)
		defer recoverHubPanic("client.writePump")
		c.writePump()
	}()
	// Join rejection and a normal disconnect both close the client. Waiting
	// here, before Serve returns, keeps writePump's reads of the liveness
	// timings ordered before the next caller — including a test that shrinks
	// them — instead of racing a pump that outlived this call.
	stopWrite := func() {
		c.close()
		<-writeDone
	}
	if _, ok := h.JoinWith(code, c, pid, opts); !ok {
		c.drainOutbound(500 * time.Millisecond)
		stopWrite()
		return
	}
	// Deferred (not sequential): a panic anywhere in readPump's dispatch
	// (h.Relay/h.SetState/h.SetSeat/h.Kick) must still free this client's
	// room slot and close its socket, or the room never reaps it — its seat
	// stays occupied, and if it was host, SetState is permanently stuck
	// (only the host may call it) until a same-pid reconnect happens to
	// clear the tombstone. The transport layer's recoverPanic middleware
	// only stops the process from crashing; it never runs this cleanup.
	defer func() {
		h.Leave(code, c)
		stopWrite()
	}()

	c.readPump(h, code) // blocks until read error / close
}

func (c *Client) readPump(h *Hub, code string) {
	for {
		opcode, data, err := c.conn.ReadMessage()
		if err != nil {
			return
		}
		if opcode != ws.OpText {
			continue // reject binary frames so raw non-UTF-8 bytes never enter text broadcasts
		}
		state := bytes.HasPrefix(data, stateFramePrefix)
		if state {
			if !c.stateLimiter.Allow() {
				c.notify(errThrottled)
				continue // throttle a fast-sending peer rather than processing every frame
			}
			// Reject oversized non-host state frames before decoding JSON so
			// guests/spectators cannot amplify CPU via 1 MiB state payloads.
			if len(data) > maxRelayFrameSize && !h.isHost(code, c) {
				c.notify(errFrameTooLarge)
				continue
			}
		} else {
			if !c.frames.Allow() {
				continue // a flood: not even decoded
			}
			if len(data) > maxRelayFrameSize {
				c.notify(errFrameTooLarge)
				continue // only state may be this large
			}
		}
		var in Inbound
		if json.Unmarshal(data, &in) != nil {
			continue // ignore malformed frames rather than dropping the game
		}
		if state && in.T != typeState {
			continue // a later "t" key cannot borrow the state budget
		}
		if in.T == typeSeat || in.T == typeKick {
			if len(data) > maxControlFrame {
				c.notify(errFrameTooLarge)
				continue
			}
			if !c.limiter.Allow() {
				c.notify(errThrottled)
				continue
			}
		}
		switch in.T {
		case typeRelay:
			tags, ok := c.admitRelayTags(in.D)
			if !ok {
				continue
			}
			var throttled bool
			switch in.To {
			case "":
				throttled = h.relayPrevalidated(code, c, in.D, tags)
			case relayToHost:
				throttled = h.relayToHostPrevalidated(code, c, in.D, tags)
			default:
				// Never broadcast a frame whose caller attempted to narrow `to`.
				continue
			}
			if throttled {
				c.notify(errThrottled)
			}
		case typeState:
			if !h.isHost(code, c) {
				continue
			}
			h.setState(code, c, in.D, true)
		case typeSeat:
			var s struct {
				Want string `json:"want"`
			}
			if json.Unmarshal(in.D, &s) == nil {
				switch s.Want {
				case "player":
					h.SetSeat(code, c, true)
				case "spectator":
					h.SetSeat(code, c, false)
				}
			}
		case typeKick:
			var s struct {
				PID string `json:"pid"`
				ID  string `json:"id"`
			}
			if json.Unmarshal(in.D, &s) == nil {
				if s.PID != "" {
					h.Kick(code, c, s.PID)
				} else {
					h.KickID(code, c, s.ID)
				}
			}
		case typePing:
			// Optional application-level heartbeat; keepalive already handled.
		}
	}
}

func (c *Client) admitRelayTags(d json.RawMessage) (relayTags, bool) {
	if len(d) > maxRelayBytes {
		c.notify(errFrameTooLarge)
		return relayTags{}, false
	}
	if !c.relayBytes.AllowN(time.Now(), len(d)) {
		c.notify(errThrottled)
		return relayTags{}, false
	}
	tags := inspectRelayTags(d)
	if tags.isPresence {
		return tags, c.presence.Allow()
	}
	if !c.limiter.Allow() {
		c.notify(errThrottled)
		return relayTags{}, false
	}
	return tags, true
}

func (c *Client) keepalive() {
	defer c.pinging.Store(false)
	if err := c.conn.PingWithin(writeWait); err != nil {
		c.close()
	}
}

func (c *Client) writePump() {
	// This goroutine is spawned directly (go c.writePump()), not from an HTTP
	// handler, so the transport layer's recoverPanic middleware never sees a
	// panic here — unrecovered, it would kill the whole process (every room,
	// every feature this hub serves), not just this one connection.
	defer func() {
		if r := recover(); r != nil {
			slog.Error("hub: writePump panic", "error", r, "cid", c.cid)
			c.close()
		}
	}()
	ticker := time.NewTicker(pingPeriod())
	defer ticker.Stop()
	for {
		select {
		case <-c.closed:
			return
		case msg := <-c.out:
			if err := c.writeQueued(msg); err != nil {
				c.close()
				return
			}
		case <-ticker.C:
			// Liveness is judged by pong receipt, not by application-message
			// traffic: ReadMessage's own deadline is a generous last-resort
			// backstop (see ws.readSafetyNet), so an idle-but-alive peer that
			// keeps ponging must not be disconnected here just because it has
			// sent no app data. A peer that has gone genuinely quiet — no pong
			// in over pongWait — is stale regardless of what readPump sees, so
			// close it proactively rather than waiting on the safety net.
			if time.Since(c.conn.LastPong()) > pongWait() {
				c.close()
				return
			}
			// Ping waits for its pong, so it runs off the pump: data frames keep
			// flowing meanwhile instead of queueing (and overflowing c.out) for
			// a round trip. A failed or unanswered ping still closes the peer.
			if c.pinging.CompareAndSwap(false, true) {
				go func() {
					defer recoverHubPanic("client.keepalive")
					c.keepalive()
				}()
			}
		case ack := <-c.flush:
			// Write out everything queued as of this request before acking, so a
			// caller blocked in drainOutbound knows every message enqueued before
			// its call has actually reached the socket (not merely left the
			// channel) once ack is closed.
			for drained := false; !drained; {
				select {
				case msg := <-c.out:
					if err := c.writeQueued(msg); err != nil {
						close(ack)
						c.close()
						return
					}
				default:
					drained = true
				}
			}
			close(ack)
		}
	}
}
