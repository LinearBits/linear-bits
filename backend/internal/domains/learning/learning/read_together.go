package learning

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning/sqlcgen"
)

// reader is what a single-statement read runs on: the pool, or the batch of a
// readTogether call. A read that goes to the pool directly still works inside
// one, as its own round trip.
func (r *Repository) reader() database.DBTX {
	if r.batch != nil {
		return r.batch
	}
	return r.db.Pool()
}

func (r *Repository) queries() *sqlcgen.Queries {
	if r.batch != nil {
		return sqlcgen.New(r.batch)
	}
	return r.q
}

// together runs independent single-statement reads in one round trip, in
// order. See database.Together.
func (r *Repository) together(ctx context.Context, reads ...func(*Repository) error) error {
	on := make([]func(database.DBTX) error, len(reads))
	for i, read := range reads {
		on[i] = func(q database.DBTX) error {
			batched := *r
			batched.batch = q
			return read(&batched)
		}
	}
	return database.Together(ctx, r.db.Pool(), on...)
}

// batchingStore is implemented by Repository.
type batchingStore interface {
	readStoresTogether(ctx context.Context, reads ...func(Store) error) error
}

func (r *Repository) readStoresTogether(ctx context.Context, reads ...func(Store) error) error {
	on := make([]func(*Repository) error, len(reads))
	for i, read := range reads {
		on[i] = func(repo *Repository) error { return read(repo) }
	}
	return r.together(ctx, on...)
}

// readTogether runs independent single-statement reads in order, in one round
// trip when the store can. A sync pull lists its rows before its delete
// records: a row deleted in between is then in both, and the device drops it.
func (h *Handler) readTogether(ctx context.Context, reads ...func(Store) error) error {
	if store, ok := h.repo.(batchingStore); ok {
		return store.readStoresTogether(ctx, reads...)
	}
	for _, read := range reads {
		if err := read(h.repo); err != nil {
			return err
		}
	}
	return nil
}
