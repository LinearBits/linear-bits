package migrate

import (
	"context"
	"sort"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Inspect compares a database's ledger with the tree without changing either.
func (r *Runner) Inspect(ctx context.Context, pool *pgxpool.Pool) (Status, error) {
	versions, err := r.Versions()
	if err != nil {
		return Status{}, err
	}
	status := Status{TotalCount: len(versions)}
	if len(versions) > 0 {
		status.LatestVersion = versions[len(versions)-1]
	}
	status.ChecksumTracking, err = checksumColumnExists(ctx, pool)
	if err != nil {
		return status, err
	}

	applied, err := loadApplied(ctx, pool, status.ChecksumTracking)
	if err != nil {
		return status, err
	}

	expected, err := r.checksums()
	if err != nil {
		return status, err
	}
	for _, version := range versions {
		recorded, ok := applied[version]
		if !ok {
			status.Pending = append(status.Pending, version)
			continue
		}
		status.AppliedVersion = version
		status.AppliedCount++
		if recorded == "" {
			status.Unverified = append(status.Unverified, version)
			continue
		}
		if !matchesBaseline(version, recorded, expected[version]) {
			status.Drifted = append(status.Drifted, version)
		}
	}
	for version := range applied {
		if CompareVersions(version, status.DatabaseVersion) > 0 {
			status.DatabaseVersion = version
		}
		if _, retired := r.rules.Retired[version]; retired {
			status.Retired = append(status.Retired, version)
			continue
		}
		if _, known := expected[version]; !known {
			status.Unexpected = append(status.Unexpected, version)
		}
	}
	sort.Strings(status.Retired)
	sort.Strings(status.Unexpected)
	return status, nil
}

// RevokeLedgerWrites revokes DML privileges on public.schema_migrations from
// runtimeRole so a compromised runtime session cannot tamper with the ledger.
func RevokeLedgerWrites(ctx context.Context, ownerPool *pgxpool.Pool, runtimeRole string) error {
	runtimeRole = strings.TrimSpace(runtimeRole)
	if ownerPool == nil || runtimeRole == "" {
		return nil
	}
	roleIdent := pgx.Identifier{runtimeRole}.Sanitize()
	_, err := ownerPool.Exec(ctx,
		"DO $$ BEGIN IF to_regclass('public.schema_migrations') IS NOT NULL THEN "+
			"EXECUTE 'REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.schema_migrations FROM "+
			strings.ReplaceAll(roleIdent, "'", "''")+"'; END IF; END $$")
	return err
}
