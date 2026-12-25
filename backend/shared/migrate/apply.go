package migrate

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// NoTransaction reports whether a migration opts out of the per-file
// transaction via a leading "-- migrate:no-transaction" comment directive.
// Use this only for statements PostgreSQL forbids inside a transaction block
// (such as CREATE INDEX CONCURRENTLY).
func NoTransaction(body []byte) bool {
	for _, raw := range strings.Split(string(body), "\n") {
		line := strings.TrimSpace(raw)
		if line == "" {
			continue
		}
		if !strings.HasPrefix(line, "--") {
			return false
		}
		directive := strings.ToLower(strings.TrimSpace(strings.TrimPrefix(line, "--")))
		if directive == "migrate:no-transaction" {
			return true
		}
	}
	return false
}

func (r *Runner) decidePending(ctx context.Context, conn *pgxpool.Conn, pending []string) (map[string]Action, error) {
	decisions := make(map[string]Action)
	for _, version := range pending {
		decide := r.rules.Decide[version]
		if decide == nil {
			continue
		}
		body, err := r.read(version)
		if err != nil {
			return nil, fmt.Errorf("read %s.sql: %w", version, err)
		}
		action, err := decide(ctx, conn, Migration{Version: version, Body: body})
		if err != nil {
			return nil, fmt.Errorf("%s: %w", version, err)
		}
		decisions[version] = action
	}
	return decisions, nil
}

func (r *Runner) applyMigration(ctx context.Context, conn *pgxpool.Conn, migration Migration, action Action, checksum string, withChecksum bool) error {
	if NoTransaction(migration.Body) {
		return r.applyMigrationNoTx(ctx, conn, migration, action, checksum, withChecksum)
	}
	name := migration.Version + ".sql"
	tx, err := conn.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin %s: %w", name, err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	// Migrations may outlast the statement timeout set for request-serving queries.
	if _, err := tx.Exec(ctx, `
set local statement_timeout = 0;
set local lock_timeout = '15s'`); err != nil {
		return fmt.Errorf("configure migration timeouts for %s: %w", name, err)
	}
	if action != Record {
		if before := r.rules.Before[migration.Version]; before != nil {
			if err := before(ctx, tx, migration); err != nil {
				return fmt.Errorf("apply %s: %w", name, err)
			}
		}
		if _, err := tx.Exec(ctx, Body(migration.Body)); err != nil {
			return fmt.Errorf("apply %s: %w", name, err)
		}
	}

	if withChecksum {
		_, err = tx.Exec(ctx,
			`insert into public.schema_migrations(version, checksum) values ($1, $2)`,
			migration.Version, checksum,
		)
	} else {
		_, err = tx.Exec(ctx,
			`insert into public.schema_migrations(version) values ($1)`,
			migration.Version,
		)
	}
	if err != nil {
		return fmt.Errorf("record %s: %w", name, err)
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit %s: %w", name, err)
	}
	return nil
}

func (r *Runner) applyMigrationNoTx(ctx context.Context, conn *pgxpool.Conn, migration Migration, action Action, checksum string, withChecksum bool) error {
	name := migration.Version + ".sql"
	if action != Record && r.rules.Before[migration.Version] != nil {
		return fmt.Errorf("apply %s: migrate:no-transaction cannot be combined with a transactional Before hook", name)
	}
	if _, err := conn.Exec(ctx, `
set statement_timeout = 0;
set lock_timeout = '15s'`); err != nil {
		return fmt.Errorf("configure migration timeouts for %s: %w", name, err)
	}
	defer func() {
		resetCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
		defer cancel()
		_, _ = conn.Exec(resetCtx, `reset statement_timeout; reset lock_timeout`)
	}()

	if action != Record {
		if _, err := conn.Exec(ctx, Body(migration.Body)); err != nil {
			return fmt.Errorf("apply %s: %w", name, err)
		}
	}

	var err error
	if withChecksum {
		_, err = conn.Exec(ctx,
			`insert into public.schema_migrations(version, checksum) values ($1, $2)`,
			migration.Version, checksum,
		)
	} else {
		_, err = conn.Exec(ctx,
			`insert into public.schema_migrations(version) values ($1)`,
			migration.Version,
		)
	}
	if err != nil {
		return fmt.Errorf("record %s: %w", name, err)
	}
	return nil
}
