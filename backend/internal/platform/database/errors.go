package database

import (
	"errors"

	"github.com/LinearBits/linear-bits/shared/migrate"
)

var (
	ErrEmptyContentSeed     = errors.New("embedded content seed is empty — run export-content-sql and sync backend/db/seeds/")
	ErrEmptyAchievementSeed = errors.New("embedded achievement seed is empty — sync backend/db/seeds/")
	ErrEmptyJobtraceSeed    = errors.New("embedded Linear Pad seed is empty — sync backend/db/seeds/")
	ErrMigrationDrift       = migrate.ErrDrift
	// ErrForeignMigrationLedger: public.schema_migrations was written by another
	// migration tree (the retired pre-unification tree, or a tool that does not
	// key by version). Nothing is applied; see docs/DATABASE.md.
	ErrForeignMigrationLedger = migrate.ErrForeignLedger
	ErrSeedLedgerUnavailable  = errors.New("seed ledger is unavailable — apply database migrations before running seeds")
)
