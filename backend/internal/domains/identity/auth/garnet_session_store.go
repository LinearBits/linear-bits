package auth

import (
	"context"
	"errors"
	"log/slog"
	"time"

	"github.com/alexedwards/scs/v2"

	"github.com/LinearBits/linear-bits/internal/platform/garnet"
)

const (
	garnetSessionPrefix  = "lb:sess:"
	garnetSessionReadTTL = 5 * time.Minute
)

type expiryAwareSessionStore interface {
	findWithExpiry(ctx context.Context, token string) ([]byte, time.Time, bool, error)
}

// garnetSessionStore wraps a durable Postgres scs.CtxStore with Microsoft Garnet
// as a low-latency read/write-through accelerator. Any Garnet error transparently
// falls back to the underlying Postgres store so replicas degrade safely.
type garnetSessionStore struct {
	cache    *garnet.Client
	fallback scs.CtxStore
}

func wrapSessionStoreWithGarnet(cache *garnet.Client, fallback scs.CtxStore) scs.CtxStore {
	if cache == nil || fallback == nil {
		return fallback
	}
	return &garnetSessionStore{cache: cache, fallback: fallback}
}

func (s *garnetSessionStore) Find(token string) ([]byte, bool, error) {
	return s.FindCtx(context.Background(), token)
}

func (s *garnetSessionStore) FindCtx(ctx context.Context, token string) ([]byte, bool, error) {
	if b, err := s.cache.Get(ctx, garnetSessionPrefix+token); err == nil && len(b) > 0 {
		return b, true, nil
	} else if err != nil && !errors.Is(err, garnet.ErrNil) {
		slog.WarnContext(ctx, "auth: garnet session cache get failed", "error", err)
	}
	var (
		b      []byte
		expiry time.Time
		found  bool
		err    error
	)
	if aware, ok := s.fallback.(expiryAwareSessionStore); ok {
		b, expiry, found, err = aware.findWithExpiry(ctx, token)
	} else {
		b, found, err = s.fallback.FindCtx(ctx, token)
	}
	if err != nil || !found {
		return b, found, err
	}
	ttl := garnetSessionReadTTL
	if !expiry.IsZero() {
		ttl = min(ttl, time.Until(expiry))
	}
	if ttl > 0 {
		if putErr := s.cache.Put(ctx, garnetSessionPrefix+token, b, ttl); putErr != nil {
			slog.WarnContext(ctx, "auth: garnet session cache populate failed", "error", putErr)
		}
	}
	return b, true, nil
}

func (s *garnetSessionStore) Commit(token string, b []byte, expiry time.Time) error {
	return s.CommitCtx(context.Background(), token, b, expiry)
}

func (s *garnetSessionStore) CommitCtx(ctx context.Context, token string, b []byte, expiry time.Time) error {
	if err := s.fallback.CommitCtx(ctx, token, b, expiry); err != nil {
		return err
	}
	ttl := time.Until(expiry)
	if ttl <= 0 {
		s.evictCache(ctx, token)
		return nil
	}
	if putErr := s.cache.Put(ctx, garnetSessionPrefix+token, b, ttl); putErr != nil {
		slog.WarnContext(ctx, "auth: garnet session cache put failed; evicting key", "error", putErr)
		s.evictCache(ctx, token)
	}
	return nil
}

func (s *garnetSessionStore) Delete(token string) error {
	return s.DeleteCtx(context.Background(), token)
}

func (s *garnetSessionStore) DeleteCtx(ctx context.Context, token string) error {
	err := s.fallback.DeleteCtx(ctx, token)
	s.evictCache(ctx, token)
	return err
}

func (s *garnetSessionStore) evictCache(ctx context.Context, token string) {
	if s == nil || s.cache == nil || token == "" {
		return
	}
	if delErr := s.cache.Del(ctx, garnetSessionPrefix+token); delErr != nil && !errors.Is(delErr, garnet.ErrNil) {
		slog.WarnContext(ctx, "auth: garnet session cache delete failed", "error", delErr)
	}
}

func (s *garnetSessionStore) Close() {
	if c, ok := s.fallback.(interface{ Close() }); ok {
		c.Close()
	}
}
