package featureflags

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/shared/safe"
)

// Start begins listening for feature_flags_changed notifications until ctx is cancelled.
func (s *Service) Start(ctx context.Context) {
	if s == nil || s.pool == nil {
		return
	}
	safe.GoWG(ctx, &s.listenWG, "featureflags.listen", s.listen)
}

// Wait blocks until the listener goroutine started by Start exits.
func (s *Service) Wait() {
	if s == nil {
		return
	}
	s.listenWG.Wait()
}

func (s *Service) listen(ctx context.Context) {
	backoff := 100 * time.Millisecond
	for ctx.Err() == nil {
		conn, err := s.pool.Acquire(ctx)
		if err == nil {
			// A LISTEN session is idle outside a transaction by design, so the
			// pool-wide idle_session_timeout (database.applyPoolConfig) killed it
			// every five minutes and dropped any notification sent in the gap.
			_, err = conn.Exec(ctx, `set idle_session_timeout = 0`)
		}
		if err == nil {
			_, err = conn.Exec(ctx, `listen feature_flags_changed`)
		}
		if err == nil {
			backoff = 100 * time.Millisecond
			// Drop anything cached across the disconnect window so missed NOTIFYs heal immediately.
			s.Invalidate()
			for ctx.Err() == nil {
				if _, err = conn.Conn().WaitForNotification(ctx); err != nil {
					break
				}
				s.Invalidate()
			}
		}
		if conn != nil {
			// Never hand the timeout-free session back to the pool.
			closeCtx, cancel := context.WithTimeout(context.Background(), time.Second)
			_ = conn.Hijack().Close(closeCtx)
			cancel()
		}
		if ctx.Err() != nil {
			return
		}
		timer := time.NewTimer(backoff)
		select {
		case <-ctx.Done():
			timer.Stop()
			return
		case <-timer.C:
		}
		if backoff < 5*time.Second {
			backoff *= 2
			if backoff > 5*time.Second {
				backoff = 5 * time.Second
			}
		}
	}
}
