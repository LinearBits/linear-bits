// Package ws wraps github.com/coder/websocket with the small Conn API the game
// relay expects: text messages, ping/pong keepalive, and clean close handshakes.
package ws

import (
	"context"
	"errors"
	"log/slog"
	"net"
	"net/http"
	"runtime/debug"
	"sync"
	"sync/atomic"
	"time"

	"github.com/coder/websocket"
)

// Opcodes kept for tests that assert wire-level message kinds.
const (
	opText   = 0x1
	opBinary = 0x2
)

// maxMessageBytes caps a single message; game payloads are tiny JSON blobs.
const maxMessageBytes = 1 << 20 // 1 MiB

// defaultReadSafetyNet bounds a blocked ReadMessage after the most recent pong.
// It is only a last-resort backstop against a wedged transport; writePump's
// shorter pongWait remains the primary liveness check.
const defaultReadSafetyNet = 5 * time.Minute

// ErrClosed is returned by ReadMessage once the peer has closed the connection.
var ErrClosed = errors.New("ws: connection closed")

// Conn is an accepted WebSocket connection.
type Conn struct {
	conn          *websocket.Conn
	remote        net.Addr
	writeDeadline time.Time
	writeMu       sync.Mutex
	lastPong      atomic.Int64 // UnixNano timestamp of the last pong frame received
	readSafetyNet time.Duration

	// One read context per connection, cancelled by a single watchdog when no
	// pong has arrived within readSafetyNet, or by Close.
	readOnce   sync.Once
	readCtx    context.Context
	readCancel context.CancelFunc
}

// Upgrade performs the RFC 6455 handshake. It wires OnPongReceived so the
// returned Conn tracks peer liveness independently of application-message
// traffic: callers should judge a connection alive by LastPong, not by
// ReadMessage activity.
func Upgrade(w http.ResponseWriter, r *http.Request) (*Conn, error) {
	c := &Conn{
		remote:        stringAddr(r.RemoteAddr),
		readSafetyNet: defaultReadSafetyNet,
	}
	c.lastPong.Store(time.Now().UnixNano())
	conn, err := websocket.Accept(w, r, &websocket.AcceptOptions{
		OriginPatterns: []string{"*"},
		OnPongReceived: func(ctx context.Context, payload []byte) {
			c.lastPong.Store(time.Now().UnixNano())
		},
	})
	if err != nil {
		return nil, err
	}
	conn.SetReadLimit(maxMessageBytes)
	c.conn = conn
	return c, nil
}

type stringAddr string

func (a stringAddr) Network() string { return "tcp" }
func (a stringAddr) String() string  { return string(a) }

// LastPong reports when the peer's most recent pong frame was received.
// Upgrade seeds it to the accept time, so a peer that hasn't ponged yet
// still reports a useful baseline instead of the zero time.
func (c *Conn) LastPong() time.Time {
	return time.Unix(0, c.lastPong.Load())
}

// SetWriteDeadline bounds how long the next write may block.
func (c *Conn) SetWriteDeadline(t time.Time) error {
	c.writeMu.Lock()
	c.writeDeadline = t
	c.writeMu.Unlock()
	return nil
}

// RemoteAddr reports the peer address for logging.
func (c *Conn) RemoteAddr() net.Addr {
	if c.remote != nil {
		return c.remote
	}
	return &net.TCPAddr{}
}

func (c *Conn) readContext() context.Context {
	c.readOnce.Do(func() {
		c.readCtx, c.readCancel = context.WithCancel(context.Background())
		if timeout := c.readSafetyNet; timeout > 0 {
			go func() {
				defer func() {
					if r := recover(); r != nil {
						slog.Error("realtime/ws: recovered panic in read safety net", "panic", r, "stack", string(debug.Stack()))
					}
				}()
				c.watchReadSafetyNet(c.readCtx, c.readCancel, timeout)
			}()
		}
	})
	return c.readCtx
}

// watchReadSafetyNet cancels the connection's read context once no pong has
// arrived for timeout, re-arming on every pong in between.
func (c *Conn) watchReadSafetyNet(ctx context.Context, cancel context.CancelFunc, timeout time.Duration) {
	delay := c.readSafetyNetRemaining(timeout)
	if delay <= 0 {
		cancel()
		return
	}
	timer := time.NewTimer(delay)
	defer timer.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-timer.C:
			delay = c.readSafetyNetRemaining(timeout)
			if delay <= 0 {
				cancel()
				return
			}
			timer.Reset(delay)
		}
	}
}

func (c *Conn) stopReads() {
	c.readOnce.Do(func() {
		c.readCtx, c.readCancel = context.WithCancel(context.Background())
	})
	c.readCancel()
}

func (c *Conn) readSafetyNetRemaining(timeout time.Duration) time.Duration {
	lastPong := c.lastPong.Load()
	if lastPong == 0 {
		return timeout
	}
	elapsed := time.Since(time.Unix(0, lastPong))
	if elapsed <= 0 {
		return timeout
	}
	if elapsed >= timeout {
		return 0
	}
	return timeout - elapsed
}

func (c *Conn) writeCtx() (context.Context, context.CancelFunc) {
	c.writeMu.Lock()
	deadline := c.writeDeadline
	c.writeMu.Unlock()
	if !deadline.IsZero() {
		return context.WithDeadline(context.Background(), deadline)
	}
	return context.Background(), func() {}
}

// ReadMessage returns the next complete application message (text or binary).
func (c *Conn) ReadMessage() (opcode byte, payload []byte, err error) {
	typ, data, err := c.conn.Read(c.readContext())
	if err != nil {
		if websocket.CloseStatus(err) != -1 || errors.Is(err, context.DeadlineExceeded) || errors.Is(err, context.Canceled) {
			return 0, nil, ErrClosed
		}
		return 0, nil, err
	}
	switch typ {
	case websocket.MessageText:
		return opText, data, nil
	case websocket.MessageBinary:
		return opBinary, data, nil
	default:
		return 0, nil, errors.New("ws: unsupported message type")
	}
}

// WriteText sends a UTF-8 text message.
func (c *Conn) WriteText(s []byte) error {
	ctx, cancel := c.writeCtx()
	defer cancel()
	return c.conn.Write(ctx, websocket.MessageText, s)
}

// Ping sends a ping control frame for keepalive.
func (c *Conn) Ping() error {
	ctx, cancel := c.writeCtx()
	defer cancel()
	return c.conn.Ping(ctx)
}

// PingWithin sends a ping and waits up to timeout for its pong. Unlike Ping it
// does not use the shared write deadline, so it can run beside data writes.
func (c *Conn) PingWithin(timeout time.Duration) error {
	ctx, cancel := context.WithTimeout(context.Background(), timeout)
	defer cancel()
	return c.conn.Ping(ctx)
}

// Close sends a close frame (best effort) and tears down the socket.
func (c *Conn) Close() error {
	err := c.conn.Close(websocket.StatusNormalClosure, "")
	// After the handshake: cancelling an in-flight Read first would make the
	// library drop the socket without a close frame.
	c.stopReads()
	return err
}
