package auth

import (
	"context"
	"errors"
	"time"

	"github.com/alexedwards/scs/v2"

	"github.com/LinearBits/linear-bits/internal/platform/garnet"
)

const garnetSessionPrefix = "lb:sess:"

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
	}
	b, found, err := s.fallback.FindCtx(ctx, token)
	if err != nil || !found {
		return b, found, err
	}
	_ = s.cache.Put(ctx, garnetSessionPrefix+token, b, 5*time.Minute)
	return b, true, nil
}

func (s *garnetSessionStore) Commit(token string, b []byte, expiry time.Time) error {
	return s.CommitCtx(context.Background(), token, b, expiry)
}

func (s *garnetSessionStore) CommitCtx(ctx context.Context, token string, b []byte, expiry time.Time) error {
	if err := s.fallback.CommitCtx(ctx, token, b, expiry); err != nil {
		return err
	}
	if ttl := time.Until(expiry); ttl > 0 {
		_ = s.cache.Put(ctx, garnetSessionPrefix+token, b, ttl)
	}
	return nil
}

func (s *garnetSessionStore) Delete(token string) error {
	return s.DeleteCtx(context.Background(), token)
}

func (s *garnetSessionStore) DeleteCtx(ctx context.Context, token string) error {
	err := s.fallback.DeleteCtx(ctx, token)
	if delErr := s.cache.Del(ctx, garnetSessionPrefix+token); delErr != nil && !errors.Is(delErr, garnet.ErrNil) {
		_ = delErr
	}
	return err
}

func (s *garnetSessionStore) Close() {
	if c, ok := s.fallback.(interface{ Close() }); ok {
		c.Close()
	}
}
