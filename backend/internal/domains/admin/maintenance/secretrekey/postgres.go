package secretrekey

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
)

type transactionBeginner interface {
	Begin(context.Context) (pgx.Tx, error)
}

type PostgresStore struct {
	db             transactionBeginner
	schema         string
	usersTable     string
	jobSchema      string
	crmOpsSchema   string
	platformSchema string
}

func NewPostgresStore(db transactionBeginner) *PostgresStore {
	return &PostgresStore{
		db:             db,
		schema:         "identity",
		usersTable:     "users",
		jobSchema:      "jobs",
		crmOpsSchema:   "collab",
		platformSchema: "platform",
	}
}

// newPostgresStoreInSchema reads every target from one schema (integration tests).
func newPostgresStoreInSchema(db transactionBeginner, schema string) *PostgresStore {
	return &PostgresStore{
		db:             db,
		schema:         schema,
		usersTable:     "profiles",
		jobSchema:      schema,
		crmOpsSchema:   schema,
		platformSchema: schema,
	}
}

func (s *PostgresStore) RewriteBatch(
	ctx context.Context,
	target Target,
	cursor Cursor,
	limit int,
	rewrite RewriteFunc,
) (BatchResult, error) {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return BatchResult{}, fmt.Errorf("begin batch: %w", err)
	}
	defer func() {
		rollbackContext, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = tx.Rollback(rollbackContext)
	}()
	if _, err := tx.Exec(ctx, `set local lock_timeout = '5s'`); err != nil {
		return BatchResult{}, fmt.Errorf("set batch lock timeout: %w", err)
	}
	// Marks this whole transaction as a rekey session once, rather than once
	// per row updateProfileRecord touches — see rekeySessionApplicationName.
	if _, err := tx.Exec(ctx, `select set_config('application_name', $1, true)`, rekeySessionApplicationName); err != nil {
		return BatchResult{}, fmt.Errorf("mark rekey session: %w", err)
	}

	records, err := s.selectRecords(ctx, tx, target, cursor, limit)
	if err != nil {
		return BatchResult{}, err
	}
	result := BatchResult{Scanned: int64(len(records)), Done: len(records) < limit}
	if len(records) > 0 {
		last := records[len(records)-1]
		result.Next = Cursor{ProfileID: last.ProfileID, Provider: last.Provider, Valid: true}
	}
	for _, record := range records {
		reencrypted, changed, err := rewrite(record)
		if err != nil {
			return BatchResult{}, fmt.Errorf("decrypt stored secret: %w", err)
		}
		if !changed {
			result.Unchanged++
			continue
		}
		if err := s.updateRecord(ctx, tx, target, record, reencrypted); err != nil {
			return BatchResult{}, err
		}
		result.Reencrypted++
	}
	if err := tx.Commit(ctx); err != nil {
		return BatchResult{}, fmt.Errorf("commit batch: %w", err)
	}
	return result, nil
}

func (s *PostgresStore) selectRecords(ctx context.Context, tx pgx.Tx, target Target, cursor Cursor, limit int) ([]Record, error) {
	var query string
	switch target {
	case TargetProfiles:
		query = fmt.Sprintf(`
			select id::text, ''::text, openai_api_key_enc
			from %s
			where openai_api_key_enc is not null
			  and octet_length(openai_api_key_enc) > 0
			  and ($1::uuid is null or id > $1::uuid)
			order by id
			limit $2
			for update`, s.table(s.usersTable))
	case TargetAI:
		query = fmt.Sprintf(`
			select profile_id::text, provider, api_key_enc
			from %s
			where ($1::uuid is null or (profile_id, provider) > ($1::uuid, $2::text))
			order by profile_id, provider
			limit $3
			for update`, s.table("profile_ai_integrations"))
	case TargetStorage:
		query = fmt.Sprintf(`
			select profile_id::text, provider, credentials_enc
			from %s
			where ($1::uuid is null or (profile_id, provider) > ($1::uuid, $2::text))
			order by profile_id, provider
			limit $3
			for update`, s.table("profile_storage_integrations"))
	case TargetAIApplyDefaultPassword:
		query = fmt.Sprintf(`
			select profile_id::text, ''::text, site_password_enc
			from %s
			where site_password_enc is not null
			  and octet_length(site_password_enc) > 0
			  and ($1::uuid is null or profile_id > $1::uuid)
			order by profile_id
			limit $2
			for update`, s.jobTable("jobtrace_ai_apply_settings"))
	case TargetAIApplySiteAccounts:
		query = fmt.Sprintf(`
			select profile_id::text, site_key, password_enc
			from %s
			where ($1::uuid is null or (profile_id, site_key) > ($1::uuid, $2::text))
			order by profile_id, site_key
			limit $3
			for update`, s.jobTable("jobtrace_site_accounts"))
	case TargetCalendarConnections:
		query = fmt.Sprintf(`
			select profile_id::text, provider, credentials_enc
			from %s
			where ($1::uuid is null or (profile_id, provider) > ($1::uuid, $2::text))
			order by profile_id, provider
			limit $3
			for update`, s.crmOpsTable("calendly_calendar_connections"))
	case TargetMCPExternalServers:
		query = fmt.Sprintf(`
			select profile_id::text, id::text, secret_enc
			from %s
			where secret_enc is not null
			  and octet_length(secret_enc) > 0
			  and ($1::uuid is null or (profile_id, id) > ($1::uuid, nullif($2::text, '')::uuid))
			order by profile_id, id
			limit $3
			for update`, s.platformTable("mcp_external_servers"))
	default:
		return nil, fmt.Errorf("unsupported re-encryption target")
	}

	var profileID any
	if cursor.Valid {
		profileID = cursor.ProfileID
	}
	args := []any{profileID, cursor.Provider, limit}
	if keyedByProfileOnly(target) {
		args = []any{profileID, limit}
	}
	rows, err := tx.Query(ctx, query, args...)
	if err != nil {
		return nil, fmt.Errorf("select batch: %w", err)
	}
	defer rows.Close()
	records := make([]Record, 0, limit)
	for rows.Next() {
		var record Record
		if err := rows.Scan(&record.ProfileID, &record.Provider, &record.Encrypted); err != nil {
			return nil, fmt.Errorf("scan batch: %w", err)
		}
		records = append(records, record)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("read batch: %w", err)
	}
	return records, nil
}

func (s *PostgresStore) updateRecord(ctx context.Context, tx pgx.Tx, target Target, record Record, reencrypted []byte) error {
	var (
		command pgconnCommandTag
		err     error
	)
	switch target {
	case TargetProfiles:
		return s.updateProfileRecord(ctx, tx, record, reencrypted)
	case TargetAI:
		command, err = execCommand(ctx, tx, fmt.Sprintf(`
			update %s
			set api_key_enc = $4
			where profile_id = $1 and provider = $2 and api_key_enc = $3
		`, s.table("profile_ai_integrations")), record.ProfileID, record.Provider, record.Encrypted, reencrypted)
	case TargetStorage:
		command, err = execCommand(ctx, tx, fmt.Sprintf(`
			update %s
			set credentials_enc = $4
			where profile_id = $1 and provider = $2 and credentials_enc = $3
		`, s.table("profile_storage_integrations")), record.ProfileID, record.Provider, record.Encrypted, reencrypted)
	case TargetAIApplyDefaultPassword:
		command, err = execCommand(ctx, tx, fmt.Sprintf(`
			update %s
			set site_password_enc = $3
			where profile_id = $1 and site_password_enc = $2
		`, s.jobTable("jobtrace_ai_apply_settings")), record.ProfileID, record.Encrypted, reencrypted)
	case TargetAIApplySiteAccounts:
		command, err = execCommand(ctx, tx, fmt.Sprintf(`
			update %s
			set password_enc = $4
			where profile_id = $1 and site_key = $2 and password_enc = $3
		`, s.jobTable("jobtrace_site_accounts")), record.ProfileID, record.Provider, record.Encrypted, reencrypted)
	case TargetCalendarConnections:
		command, err = execCommand(ctx, tx, fmt.Sprintf(`
			update %s
			set credentials_enc = $4
			where profile_id = $1 and provider = $2 and credentials_enc = $3
		`, s.crmOpsTable("calendly_calendar_connections")), record.ProfileID, record.Provider, record.Encrypted, reencrypted)
	case TargetMCPExternalServers:
		command, err = execCommand(ctx, tx, fmt.Sprintf(`
			update %s
			set secret_enc = $4
			where profile_id = $1 and id = $2::uuid and secret_enc = $3
		`, s.platformTable("mcp_external_servers")), record.ProfileID, record.Provider, record.Encrypted, reencrypted)
	default:
		return fmt.Errorf("unsupported re-encryption target")
	}
	if err != nil {
		return fmt.Errorf("update stored secret: %w", err)
	}
	if command.RowsAffected() != 1 {
		return fmt.Errorf("stored secret changed during update")
	}
	return nil
}

// rekeySessionApplicationName marks this transaction as a rekey session, not
// a live write, for the profiles_sync_legacy_openai_integration trigger
// (migration 202) to skip: rekeying always changes openai_api_key_enc's
// ciphertext bytes even when the plaintext does not, and without this the
// trigger would still fire and re-derive profile_ai_integrations from the
// rekeyed row on every pass. SET LOCAL so it only applies to this
// transaction and reverts automatically on commit or rollback, regardless of
// which pool or connection-level defaults the caller's transaction came from.
const rekeySessionApplicationName = "linear-pad-secret-rekey"

func (s *PostgresStore) updateProfileRecord(
	ctx context.Context,
	tx pgx.Tx,
	record Record,
	reencrypted []byte,
) error {
	command, err := execCommand(ctx, tx, fmt.Sprintf(`
		update %s
		set openai_api_key_enc = $3
		where id = $1 and openai_api_key_enc = $2
	`, s.table(s.usersTable)), record.ProfileID, record.Encrypted, reencrypted)
	if err != nil {
		return fmt.Errorf("update profile secret: %w", err)
	}
	if command.RowsAffected() != 1 {
		return fmt.Errorf("stored secret changed during update")
	}
	return nil
}

func (s *PostgresStore) table(name string) string {
	return pgx.Identifier{s.schema, name}.Sanitize()
}

func (s *PostgresStore) jobTable(name string) string {
	return pgx.Identifier{s.jobSchema, name}.Sanitize()
}

func (s *PostgresStore) crmOpsTable(name string) string {
	return pgx.Identifier{s.crmOpsSchema, name}.Sanitize()
}

func (s *PostgresStore) platformTable(name string) string {
	return pgx.Identifier{s.platformSchema, name}.Sanitize()
}

// keyedByProfileOnly reports targets with one row per profile (no Provider).
func keyedByProfileOnly(target Target) bool {
	return target == TargetProfiles || target == TargetAIApplyDefaultPassword
}

type pgconnCommandTag interface {
	RowsAffected() int64
}

func execCommand(ctx context.Context, tx pgx.Tx, sql string, arguments ...any) (pgconnCommandTag, error) {
	return tx.Exec(ctx, sql, arguments...)
}
