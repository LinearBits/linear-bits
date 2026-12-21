package database

import (
	"context"
	"errors"

	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// Read is one statement for Together, storing its result as it goes.
type Read = func(postgres.DBTX) error

// Together runs independent reads in one round trip, in the order given, each
// seeing what committed before it started. Every read must issue exactly one
// statement on the DBTX it is handed and nothing that depends on another
// read's result: it is called twice, first to learn its statement and then to
// read that statement's rows. The reads share one implicit transaction, so the
// first failure fails them all.
func Together(ctx context.Context, db postgres.BatchSender, reads ...Read) error {
	batch := &pgx.Batch{}
	queued := make([]Read, 0, len(reads))
	for _, read := range reads {
		statement := &capturedStatement{}
		if err := read(statement); !statement.issued {
			if err != nil {
				return err
			}
			continue
		}
		batch.Queue(statement.sql, statement.args...)
		queued = append(queued, read)
	}
	if len(queued) == 0 {
		return nil
	}
	results := db.SendBatch(ctx, batch)
	for _, read := range queued {
		if err := read(batchReader{results}); err != nil {
			_ = results.Close()
			return err
		}
	}
	return results.Close()
}

var errStatementCaptured = errors.New("database: statement captured for a batch")

type capturedStatement struct {
	sql    string
	args   []any
	issued bool
}

func (c *capturedStatement) capture(sql string, args []any) {
	if !c.issued {
		c.sql, c.args, c.issued = sql, args, true
	}
}

func (c *capturedStatement) Exec(_ context.Context, sql string, args ...any) (pgconn.CommandTag, error) {
	c.capture(sql, args)
	return pgconn.CommandTag{}, errStatementCaptured
}

func (c *capturedStatement) Query(_ context.Context, sql string, args ...any) (pgx.Rows, error) {
	c.capture(sql, args)
	return nil, errStatementCaptured
}

func (c *capturedStatement) QueryRow(_ context.Context, sql string, args ...any) pgx.Row {
	c.capture(sql, args)
	return capturedRow{}
}

type capturedRow struct{}

func (capturedRow) Scan(...any) error { return errStatementCaptured }

type batchReader struct{ results pgx.BatchResults }

func (b batchReader) Exec(context.Context, string, ...any) (pgconn.CommandTag, error) {
	return b.results.Exec()
}

func (b batchReader) Query(context.Context, string, ...any) (pgx.Rows, error) {
	return b.results.Query()
}

func (b batchReader) QueryRow(context.Context, string, ...any) pgx.Row {
	return b.results.QueryRow()
}
