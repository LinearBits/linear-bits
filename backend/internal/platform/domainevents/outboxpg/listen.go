package outboxpg

import (
	"context"
	"log/slog"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

const (
	listenRetryDelay = 2 * time.Second
	listenMaxBackoff = 30 * time.Second
)

// Listen keeps a dedicated connection subscribed to NotifyChannel and invokes
// onWake whenever a transaction commits a new durable event. It also wakes once
// after (re)subscribing so events committed while disconnected are drained
// immediately rather than waiting for the poll interval.
func (s *Store) Listen(ctx context.Context, onWake func()) {
	if s == nil || s.pool == nil || onWake == nil {
		return
	}
	backoff := listenRetryDelay
	for ctx.Err() == nil {
		err := s.listenOnce(ctx, onWake)
		if ctx.Err() != nil {
			return
		}
		if err != nil {
			slog.WarnContext(ctx, "outboxpg: LISTEN dropped; reconnecting", "channel", NotifyChannel, "error", err, "retry_in", backoff)
		}
		timer := time.NewTimer(backoff)
		select {
		case <-ctx.Done():
			timer.Stop()
			return
		case <-timer.C:
		}
		backoff = min(backoff*2, listenMaxBackoff)
	}
}

func (s *Store) listenOnce(ctx context.Context, onWake func()) error {
	conn, err := s.pool.Acquire(ctx)
	if err != nil {
		return err
	}
	defer conn.Release()

	if _, err := conn.Exec(ctx, "SET idle_session_timeout = 0"); err != nil {
		return err
	}
	if _, err := conn.Exec(ctx, "LISTEN "+NotifyChannel); err != nil {
		return err
	}
	onWake()
	return waitNotifications(ctx, conn, onWake)
}

func waitNotifications(ctx context.Context, conn *pgxpool.Conn, onWake func()) error {
	for {
		if _, err := conn.Conn().WaitForNotification(ctx); err != nil {
			return err
		}
		onWake()
	}
}
