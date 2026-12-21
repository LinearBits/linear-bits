package dbtest

import (
	"context"
	"net"
	"sync/atomic"

	"github.com/jackc/pgx/v5/pgxpool"
)

// RoundTrips counts the times a pool's connections sent something to Postgres
// and then waited for the answer, which is what a request pays network latency
// for. Statements sent together count once.
type RoundTrips struct{ n atomic.Int64 }

// CountRoundTrips counts on every connection cfg opens from now on.
func CountRoundTrips(cfg *pgxpool.Config) *RoundTrips {
	counter := &RoundTrips{}
	dial := cfg.ConnConfig.DialFunc
	cfg.ConnConfig.DialFunc = func(ctx context.Context, network, addr string) (net.Conn, error) {
		conn, err := dial(ctx, network, addr)
		if err != nil {
			return nil, err
		}
		return &countingConn{Conn: conn, counter: counter}, nil
	}
	return counter
}

// During returns how many round trips fn made. Call fn once beforehand: a
// connection prepares each statement the first time it sees it, and that costs
// one more.
func (r *RoundTrips) During(fn func()) int {
	before := r.n.Load()
	fn()
	return int(r.n.Load() - before)
}

type countingConn struct {
	net.Conn
	counter *RoundTrips
	sent    atomic.Bool
}

func (c *countingConn) Write(b []byte) (int, error) {
	c.sent.Store(true)
	return c.Conn.Write(b)
}

func (c *countingConn) Read(b []byte) (int, error) {
	if c.sent.Swap(false) {
		c.counter.n.Add(1)
	}
	return c.Conn.Read(b)
}
