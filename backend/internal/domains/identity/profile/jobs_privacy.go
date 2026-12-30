package profile

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

var errJobsExportUnavailable = errors.New("jobs export unavailable")

const maxLegacyJobsExportBytes = 64 << 20
const legacyJobsPrivacyTimeout = 20 * time.Second

// LegacyJobsPrivacy serves account requests against the separate archived Jobs
// database. Which archived tables it reads and erases is linear-job's archive
// plan; the account lookup and the profiles scrub stay here.
type LegacyJobsPrivacy struct {
	pool *pgxpool.Pool
	plan jobcontract.LegacyArchivePlan
}

// OpenLegacyJobsPrivacy keeps standalone installs independent of an archive.
// Legacy HTTP settings without their replacement must never silently drop archived accounts from exports.
func OpenLegacyJobsPrivacy(ctx context.Context, primaryDatabase string) (*LegacyJobsPrivacy, error) {
	legacy := config.LoadLegacyJobsPrivacy()
	dsn := legacy.DatabaseURL
	if dsn == "" {
		if legacy.APIBaseURL != "" || legacy.ServiceToken != "" {
			return nil, errors.New("LEGACY_JOBS_PRIVACY_DATABASE_URL is required when legacy Jobs HTTP settings are present")
		}
		return nil, nil
	}

	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		return nil, errors.New("LEGACY_JOBS_PRIVACY_DATABASE_URL is not a valid Postgres connection string")
	}
	expectedDatabase := cfg.ConnConfig.Database
	if primaryDatabase == "" || expectedDatabase == "" || expectedDatabase == primaryDatabase {
		return nil, errors.New("LEGACY_JOBS_PRIVACY_DATABASE_URL must name a database distinct from the primary application database")
	}
	jobsPlan := registeredJobsPlan()
	if jobsPlan == nil || jobsPlan.Legacy.SchemaProbe == "" {
		return nil, errors.New("LEGACY_JOBS_PRIVACY_DATABASE_URL needs a binary built with Jobs (-tags jobs_embedded)")
	}
	plan := jobsPlan.Legacy
	if err := validateLegacyArchivePlan(plan); err != nil {
		return nil, err
	}
	cfg.MaxConns = 2
	cfg.MinConns = 0
	cfg.MinIdleConns = 0
	cfg.MaxConnIdleTime = time.Minute
	cfg.AfterConnect = func(ctx context.Context, conn *pgx.Conn) error {
		var actualDatabase string
		var hasProfiles, hasProbe bool
		err := conn.QueryRow(ctx, `select current_database(), to_regclass('public.profiles') is not null,
to_regclass($1) is not null`, plan.SchemaProbe).Scan(&actualDatabase, &hasProfiles, &hasProbe)
		if err != nil || actualDatabase != expectedDatabase || !hasProfiles || !hasProbe {
			return errors.New("legacy Jobs privacy database or schema could not be verified")
		}
		return nil
	}
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, errors.New("could not initialize the legacy Jobs privacy database pool")
	}
	bootCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	if err := pool.Ping(bootCtx); err != nil {
		pool.Close()
		return nil, errors.New("legacy Jobs privacy database is unreachable or mismatched")
	}
	return &LegacyJobsPrivacy{pool: pool, plan: plan}, nil
}

func (p *LegacyJobsPrivacy) Close() {
	if p != nil {
		p.pool.Close()
	}
}

// WithLegacyJobsPrivacy wires the optional legacy Jobs privacy archive at construction.
func WithLegacyJobsPrivacy(privacy *LegacyJobsPrivacy) RepositoryOption {
	return func(r *Repository) {
		r.legacyJobsPrivacy = privacy
	}
}

// JobsLinkEmail permits an email lookup only after Learn has verified ownership.
func JobsLinkEmail(email string, verified bool) string {
	if !verified {
		return ""
	}
	return strings.TrimSpace(email)
}

func (r *Repository) mergeLegacyJobsExport(ctx context.Context, out map[string]any, profileID, email string) error {
	if r.legacyJobsPrivacy == nil {
		return nil
	}
	data, err := r.legacyJobsPrivacy.exportAccount(ctx, profileID, email)
	if err != nil {
		return fmt.Errorf("%w: %w", errJobsExportUnavailable, err)
	}
	if data != nil {
		out["jobs"] = data
	}
	return nil
}

// EraseJobsAccount applies the archived Jobs erasure before primary account closure.
func (r *Repository) EraseJobsAccount(ctx context.Context, profileID, email string) error {
	if r == nil || r.legacyJobsPrivacy == nil {
		return nil
	}
	return r.legacyJobsPrivacy.eraseAccount(ctx, profileID, email)
}

type legacyJobsAccount struct {
	id                 pgtype.UUID
	email, displayName string
	createdAt          time.Time
}

func findLegacyJobsAccount(ctx context.Context, tx pgx.Tx, profileID, email string, lock bool) (legacyJobsAccount, error) {
	var account legacyJobsAccount
	byID := `select id, coalesce(email, ''), display_name, created_at from public.profiles where id = $1`
	byEmail := `select id, coalesce(email, ''), display_name, created_at from public.profiles where lower(email) = lower($1)`
	if lock {
		byID += " for update"
		byEmail += " for update"
	}
	if uid, err := database.ParseUUID(strings.TrimSpace(profileID)); err == nil {
		err = tx.QueryRow(ctx, byID, uid).Scan(&account.id, &account.email, &account.displayName, &account.createdAt)
		if !errors.Is(err, pgx.ErrNoRows) {
			return account, err
		}
	}
	email = strings.TrimSpace(email)
	if email == "" {
		return account, pgx.ErrNoRows
	}
	err := tx.QueryRow(ctx, byEmail, email).Scan(&account.id, &account.email, &account.displayName, &account.createdAt)
	return account, err
}

func rollbackLegacyJobs(ctx context.Context, tx pgx.Tx) {
	rollbackCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 2*time.Second)
	defer cancel()
	_ = tx.Rollback(rollbackCtx)
}

func (p *LegacyJobsPrivacy) exportAccount(ctx context.Context, profileID, email string) (map[string]any, error) {
	ctx, cancel := context.WithTimeout(ctx, legacyJobsPrivacyTimeout)
	defer cancel()
	tx, err := p.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return nil, err
	}
	defer rollbackLegacyJobs(ctx, tx)

	account, err := findLegacyJobsAccount(ctx, tx, profileID, email, false)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	out := map[string]any{"account": map[string]any{
		"email": account.email, "display_name": account.displayName, "created_at": account.createdAt,
	}}
	header, err := json.Marshal(out)
	if err != nil {
		return nil, err
	}
	remaining := maxLegacyJobsExportBytes - len(header)
	for _, q := range p.plan.ExportQueries {
		results, err := exportLegacyJobsRows(ctx, tx, account.id, q.SQL, &remaining)
		if err != nil {
			return nil, fmt.Errorf("export %s: %w", q.Key, err)
		}
		if len(results) > 0 {
			remaining -= len(q.Key) + 6
			if remaining < 0 {
				return nil, errors.New("legacy Jobs export exceeds its size limit")
			}
			out[q.Key] = results
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return out, nil
}

func exportLegacyJobsRows(ctx context.Context, tx pgx.Tx, uid pgtype.UUID, sql string, remaining *int) ([]json.RawMessage, error) {
	rows, err := tx.Query(ctx, sql, uid)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	fields := rows.FieldDescriptions()
	var result []json.RawMessage
	for rows.Next() {
		values, err := rows.Values()
		if err != nil {
			return nil, err
		}
		row := make(map[string]any, len(fields))
		for i, field := range fields {
			row[field.Name] = values[i]
		}
		encoded, err := json.Marshal(row)
		if err != nil {
			return nil, err
		}
		*remaining -= len(encoded) + 1
		if *remaining < 0 {
			return nil, errors.New("legacy Jobs export exceeds its size limit")
		}
		result = append(result, encoded)
	}
	return result, rows.Err()
}

func (p *LegacyJobsPrivacy) eraseAccount(ctx context.Context, profileID, email string) error {
	ctx, cancel := context.WithTimeout(ctx, legacyJobsPrivacyTimeout)
	defer cancel()
	tx, err := p.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer rollbackLegacyJobs(ctx, tx)

	account, err := findLegacyJobsAccount(ctx, tx, profileID, email, true)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	for _, stmt := range slices.Concat(legacyCoreErasureStatements, p.plan.ErasureStatements) {
		if _, err := tx.Exec(ctx, stmt, account.id); err != nil {
			return fmt.Errorf("erase archived Jobs data: %w", err)
		}
	}
	if _, err := tx.Exec(ctx, scrubLegacyJobsProfile, account.id); err != nil {
		return fmt.Errorf("scrub archived Jobs profile: %w", err)
	}
	return tx.Commit(ctx)
}

const scrubLegacyJobsProfile = `
update public.profiles
set email = null, display_name = 'Deleted user', password_hash = null,
    avatar_seed = '', personal_room_code = null, openai_api_key_enc = null,
    session_token = null, is_anonymous = true, is_admin = false, admin_role = '',
    plan_id = 'free', subscription_status = 'none', current_period_end = null,
    session_epoch = session_epoch + case when email is null and is_anonymous
         and display_name = 'Deleted user' then 0 else 1 end, updated_at = now()
where id = $1`

// legacyCoreErasureStatements clear the archive's copy of core tables before
// the archive plan's own statements run.
var legacyCoreErasureStatements = []string{
	`delete from public.profile_ai_integrations where profile_id = $1`,
}
