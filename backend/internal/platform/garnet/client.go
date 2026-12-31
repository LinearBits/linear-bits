// Package garnet provides a minimal, zero-dependency RESP2 client for
// Microsoft Garnet (or any Redis-compatible server). Callers leave it nil to
// keep single-node PostgreSQL and in-memory fallbacks.
package garnet

import (
	"bufio"
	"context"
	"crypto/tls"
	"errors"
	"fmt"
	"io"
	"net"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	defaultDialTimeout = 2 * time.Second
	defaultCmdTimeout  = 2 * time.Second
)

// ErrNil indicates a null bulk string reply (key missing or SET NX failed).
var ErrNil = errors.New("garnet: nil")

// Endpoint is a parsed redis:// or rediss:// connection target.
type Endpoint struct {
	TLS      bool
	Addr     string
	Host     string
	Username string
	Password string
	DB       int
}

// ParseURL parses a redis:// or rediss:// URL. An empty input returns (Endpoint{}, false, nil).
func ParseURL(raw string) (Endpoint, bool, error) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return Endpoint{}, false, nil
	}
	u, err := url.Parse(trimmed)
	if err != nil {
		return Endpoint{}, false, fmt.Errorf("garnet: invalid REDIS_URL: %w", err)
	}
	if u.Scheme != "redis" && u.Scheme != "rediss" {
		return Endpoint{}, false, fmt.Errorf("garnet: unsupported scheme %q", u.Scheme)
	}
	host := u.Hostname()
	if host == "" {
		return Endpoint{}, false, errors.New("garnet: missing host")
	}
	port := u.Port()
	if port == "" {
		port = "6379"
	}
	db := 0
	if p := strings.TrimPrefix(u.Path, "/"); p != "" {
		n, convErr := strconv.Atoi(p)
		if convErr != nil || n < 0 {
			return Endpoint{}, false, fmt.Errorf("garnet: invalid db index %q", p)
		}
		db = n
	}
	var password string
	if u.User != nil {
		password, _ = u.User.Password()
	}
	username := ""
	if u.User != nil {
		username = u.User.Username()
	}
	return Endpoint{
		TLS:      u.Scheme == "rediss",
		Addr:     net.JoinHostPort(host, port),
		Host:     host,
		Username: username,
		Password: password,
		DB:       db,
	}, true, nil
}

// Client is a concurrency-safe single-connection RESP2 client with automatic reconnect.
type Client struct {
	endpoint Endpoint
	mu       sync.Mutex
	conn     net.Conn
	reader   *bufio.Reader
	closed   bool
}

// New parses rawURL and returns a Client, or nil when rawURL is empty.
func New(rawURL string) (*Client, error) {
	ep, ok, err := ParseURL(rawURL)
	if err != nil || !ok {
		return nil, err
	}
	return &Client{endpoint: ep}, nil
}

// Close closes the underlying connection if open.
func (c *Client) Close() error {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.closed = true
	return c.closeConnLocked()
}

func (c *Client) closeConnLocked() error {
	if c.conn == nil {
		return nil
	}
	err := c.conn.Close()
	c.conn = nil
	c.reader = nil
	return err
}

func dialEndpoint(ctx context.Context, ep Endpoint) (net.Conn, *bufio.Reader, error) {
	d := net.Dialer{Timeout: defaultDialTimeout}
	conn, err := d.DialContext(ctx, "tcp", ep.Addr)
	if err != nil {
		return nil, nil, err
	}
	if ep.TLS {
		tlsConn := tls.Client(conn, &tls.Config{ServerName: ep.Host, MinVersion: tls.VersionTLS12})
		if err := tlsConn.HandshakeContext(ctx); err != nil {
			_ = conn.Close()
			return nil, nil, err
		}
		conn = tlsConn
	}
	reader := bufio.NewReaderSize(conn, 8192)
	if ep.Password != "" {
		args := []string{"AUTH", ep.Password}
		if ep.Username != "" {
			args = []string{"AUTH", ep.Username, ep.Password}
		}
		if _, err := roundTrip(conn, reader, args...); err != nil {
			_ = conn.Close()
			return nil, nil, err
		}
	}
	if ep.DB > 0 {
		if _, err := roundTrip(conn, reader, "SELECT", strconv.Itoa(ep.DB)); err != nil {
			_ = conn.Close()
			return nil, nil, err
		}
	}
	return conn, reader, nil
}

func (c *Client) ensureConnLocked(ctx context.Context) error {
	if c.closed {
		return errors.New("garnet: client closed")
	}
	if c.conn != nil {
		return nil
	}
	conn, reader, err := dialEndpoint(ctx, c.endpoint)
	if err != nil {
		return err
	}
	c.conn = conn
	c.reader = reader
	return nil
}

// Do executes a RESP2 command and returns the decoded reply value (string, int64, []byte, []any, or ErrNil).
func (c *Client) Do(ctx context.Context, args ...string) (any, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if err := c.ensureConnLocked(ctx); err != nil {
		return nil, err
	}
	deadline := time.Now().Add(defaultCmdTimeout)
	if d, ok := ctx.Deadline(); ok && d.Before(deadline) {
		deadline = d
	}
	_ = c.conn.SetDeadline(deadline)
	val, err := roundTrip(c.conn, c.reader, args...)
	if err != nil && !errors.Is(err, ErrNil) {
		var netErr net.Error
		if errors.Is(err, io.EOF) || errors.As(err, &netErr) {
			_ = c.closeConnLocked()
		}
		return nil, err
	}
	return val, err
}

// Ping verifies connectivity to Garnet.
func (c *Client) Ping(ctx context.Context) error {
	_, err := c.Do(ctx, "PING")
	return err
}

// Get fetches a key as bytes, returning ErrNil if absent.
func (c *Client) Get(ctx context.Context, key string) ([]byte, error) {
	val, err := c.Do(ctx, "GET", key)
	if err != nil {
		return nil, err
	}
	b, ok := val.([]byte)
	if !ok {
		return nil, fmt.Errorf("garnet: unexpected GET reply type %T", val)
	}
	return b, nil
}

// Put stores key=value with optional TTL (in milliseconds via PX when >0).
func (c *Client) Put(ctx context.Context, key string, value []byte, ttl time.Duration) error {
	args := []string{"SET", key, string(value)}
	if ttl > 0 {
		args = append(args, "PX", strconv.FormatInt(max(int64(1), ttl.Milliseconds()), 10))
	}
	_, err := c.Do(ctx, args...)
	return err
}

// PutNX stores key=value only if absent, returning true if written.
func (c *Client) PutNX(ctx context.Context, key string, value []byte, ttl time.Duration) (bool, error) {
	args := []string{"SET", key, string(value), "NX"}
	if ttl > 0 {
		args = append(args, "PX", strconv.FormatInt(max(int64(1), ttl.Milliseconds()), 10))
	}
	_, err := c.Do(ctx, args...)
	if errors.Is(err, ErrNil) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	return true, nil
}

// Del deletes keys.
func (c *Client) Del(ctx context.Context, keys ...string) error {
	if len(keys) == 0 {
		return nil
	}
	args := make([]string, 0, len(keys)+1)
	args = append(args, "DEL")
	args = append(args, keys...)
	_, err := c.Do(ctx, args...)
	return err
}

// IncrWindow increments a fixed-window counter and sets expiry on the first hit.
func (c *Client) IncrWindow(ctx context.Context, key string, window time.Duration) (int64, error) {
	val, err := c.Do(ctx, "INCR", key)
	if err != nil {
		return 0, err
	}
	n, ok := val.(int64)
	if !ok {
		return 0, fmt.Errorf("garnet: unexpected INCR reply type %T", val)
	}
	if n == 1 && window > 0 {
		_, _ = c.Do(ctx, "PEXPIRE", key, strconv.FormatInt(max(int64(1), window.Milliseconds()), 10))
	}
	return n, nil
}

// Publish broadcasts payload on channel.
func (c *Client) Publish(ctx context.Context, channel string, payload []byte) error {
	_, err := c.Do(ctx, "PUBLISH", channel, string(payload))
	return err
}

// Subscribe opens a dedicated connection for channel and invokes onMessage until ctx ends.
func (c *Client) Subscribe(ctx context.Context, channel string, onMessage func([]byte)) error {
	conn, reader, err := dialEndpoint(ctx, c.endpoint)
	if err != nil {
		return err
	}
	defer func() { _ = conn.Close() }()
	stop := context.AfterFunc(ctx, func() { _ = conn.Close() })
	defer stop()
	if _, err := conn.Write(encodeCommand("SUBSCRIBE", channel)); err != nil {
		return err
	}
	for {
		val, err := readResp(reader)
		if err != nil {
			if ctx.Err() != nil {
				return nil
			}
			return err
		}
		arr, ok := val.([]any)
		if !ok || len(arr) < 3 {
			continue
		}
		kind, _ := arr[0].([]byte)
		if string(kind) != "message" {
			continue
		}
		body, _ := arr[2].([]byte)
		if len(body) > 0 && onMessage != nil {
			onMessage(body)
		}
	}
}

func encodeCommand(args ...string) []byte {
	var b strings.Builder
	b.Grow(len(args) * 16)
	fmt.Fprintf(&b, "*%d\r\n", len(args))
	for _, a := range args {
		fmt.Fprintf(&b, "$%d\r\n%s\r\n", len(a), a)
	}
	return []byte(b.String())
}

func roundTrip(conn net.Conn, r *bufio.Reader, args ...string) (any, error) {
	if _, err := conn.Write(encodeCommand(args...)); err != nil {
		return nil, err
	}
	return readResp(r)
}

func readResp(r *bufio.Reader) (any, error) {
	line, err := r.ReadString('\n')
	if err != nil {
		return nil, err
	}
	line = strings.TrimSuffix(strings.TrimSuffix(line, "\n"), "\r")
	if line == "" {
		return nil, errors.New("garnet: empty reply")
	}
	switch line[0] {
	case '+':
		return line[1:], nil
	case '-':
		return nil, fmt.Errorf("garnet: %s", line[1:])
	case ':':
		return strconv.ParseInt(line[1:], 10, 64)
	case '$':
		n, err := strconv.Atoi(line[1:])
		if err != nil {
			return nil, err
		}
		if n == -1 {
			return nil, ErrNil
		}
		buf := make([]byte, n+2)
		if _, err := io.ReadFull(r, buf); err != nil {
			return nil, err
		}
		return buf[:n], nil
	case '*':
		n, err := strconv.Atoi(line[1:])
		if err != nil {
			return nil, err
		}
		if n == -1 {
			return nil, ErrNil
		}
		out := make([]any, n)
		for i := range n {
			v, err := readResp(r)
			if err != nil && !errors.Is(err, ErrNil) {
				return nil, err
			}
			out[i] = v
		}
		return out, nil
	default:
		return nil, fmt.Errorf("garnet: unexpected reply prefix %q", line[0])
	}
}
