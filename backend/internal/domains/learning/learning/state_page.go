package learning

import (
	"context"
	"time"
)

type statePageReader[T any] struct {
	list   func(context.Context, string, int) ([]T, error)
	page   func(context.Context, string, *statePageCursor, int) ([]T, error)
	before func(context.Context, string, time.Time, int) ([]T, error)
	key    func(T) statePageCursor
}

func (s statePageReader[T]) read(ctx context.Context, owner string, cursor *statePageCursor, limit int) ([]T, *statePageCursor, error) {
	var rows []T
	var err error
	switch {
	case s.page != nil && (cursor == nil || cursor.ID != ""):
		rows, err = s.page(ctx, owner, cursor, limit)
	case cursor != nil && s.before != nil:
		rows, err = s.before(ctx, owner, cursor.At, limit)
	default:
		rows, err = s.list(ctx, owner, limit)
	}
	if err != nil {
		return nil, nil, err
	}
	// Capture the raw boundary before access filtering can hide the last row
	// or even the whole page.
	if limit > 0 && len(rows) == limit {
		next := s.key(rows[len(rows)-1])
		return rows, &next, nil
	}
	return rows, nil, nil
}

func (c *statePageCursor) addTo(resp map[string]any) {
	if c != nil {
		resp["nextBefore"] = c.At.UTC().Format(time.RFC3339Nano)
		resp["nextBeforeId"] = c.ID
	}
}
