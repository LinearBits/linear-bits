package profile

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// ErrUserFileKeyOwnedElsewhere is returned when upserting a user file whose
// storage_key already belongs to a different owner profile.
var ErrUserFileKeyOwnedElsewhere = errors.New("user file: storage key belongs to another owner")

// UserFile is one row in identity.user_files.
type UserFile struct {
	ID             string
	OwnerProfileID string
	Purpose        string
	StorageKey     string
	FileName       string
	ContentType    string
	SizeBytes      int64
	SHA256         string
	CreatedAt      time.Time
}

// UpsertResumeOriginalFile upserts a resume_original metadata row without an
// external transaction.
func (r *Repository) UpsertResumeOriginalFile(ctx context.Context, file UserFile) (string, error) {
	return r.upsertResumeOriginalFile(ctx, r.db.Pool(), file)
}

// UpsertResumeOriginalFileTx upserts a resume_original metadata row inside tx
// and returns its row ID. Returns ErrUserFileKeyOwnedElsewhere if storage_key
// belongs to another owner.
func (r *Repository) UpsertResumeOriginalFileTx(ctx context.Context, tx pgx.Tx, file UserFile) (string, error) {
	return r.upsertResumeOriginalFile(ctx, tx, file)
}

func (r *Repository) upsertResumeOriginalFile(ctx context.Context, q database.DBTX, file UserFile) (string, error) {
	uid, err := database.ParseUUID(file.OwnerProfileID)
	if err != nil {
		return "", err
	}
	purpose := file.Purpose
	if purpose == "" {
		purpose = "resume_original"
	}
	var fileID string
	err = q.QueryRow(ctx, `
		insert into identity.user_files
			(owner_profile_id, purpose, storage_key, file_name, content_type, size_bytes, sha256)
		values ($1, $2, $3, $4, $5, $6, $7)
		on conflict (storage_key) do update
		   set file_name = excluded.file_name,
		       content_type = excluded.content_type,
		       size_bytes = excluded.size_bytes,
		       sha256 = excluded.sha256
		 where identity.user_files.owner_profile_id = excluded.owner_profile_id
		returning id::text`,
		uid, purpose, file.StorageKey, file.FileName,
		file.ContentType, file.SizeBytes, file.SHA256,
	).Scan(&fileID)
	if database.IsNoRows(err) {
		return "", ErrUserFileKeyOwnedElsewhere
	}
	if err != nil {
		return "", err
	}
	return fileID, nil
}

// GetUserFileByIDAndOwner returns one identity.user_files row owned by ownerID, or nil.
func (r *Repository) GetUserFileByIDAndOwner(ctx context.Context, fileID, ownerID string) (*UserFile, error) {
	fid, ok := database.ResourceUUID(fileID)
	if !ok {
		return nil, nil
	}
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	var file UserFile
	var createdAt pgtype.Timestamptz
	err = r.db.Pool().QueryRow(ctx, `
		select id::text, owner_profile_id::text, purpose, storage_key, file_name,
		       content_type, size_bytes, sha256, created_at
		from identity.user_files
		where id = $1 and owner_profile_id = $2`,
		fid, uid,
	).Scan(
		&file.ID, &file.OwnerProfileID, &file.Purpose, &file.StorageKey,
		&file.FileName, &file.ContentType, &file.SizeBytes, &file.SHA256, &createdAt,
	)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	file.CreatedAt = database.PgTimestamptzTime(createdAt)
	return &file, nil
}

// GetUserFileByIDAndOwnerTx fetches and locks a identity.user_files row FOR SHARE
// inside tx so concurrent deletes/replacements serialize cleanly.
func (r *Repository) GetUserFileByIDAndOwnerTx(ctx context.Context, tx pgx.Tx, fileID, ownerID string) (*UserFile, error) {
	fid, ok := database.ResourceUUID(fileID)
	if !ok {
		return nil, nil
	}
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	var file UserFile
	var createdAt pgtype.Timestamptz
	err = tx.QueryRow(ctx, `
		select id::text, owner_profile_id::text, purpose, storage_key, file_name,
		       content_type, size_bytes, sha256, created_at
		from identity.user_files
		where id = $1 and owner_profile_id = $2
		for share`,
		fid, uid,
	).Scan(
		&file.ID, &file.OwnerProfileID, &file.Purpose, &file.StorageKey,
		&file.FileName, &file.ContentType, &file.SizeBytes, &file.SHA256, &createdAt,
	)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	file.CreatedAt = database.PgTimestamptzTime(createdAt)
	return &file, nil
}

// DeleteUserFile removes one of ownerID's identity.user_files rows.
func (r *Repository) DeleteUserFile(ctx context.Context, fileID, ownerID string) error {
	fid, ok := database.ResourceUUID(fileID)
	if !ok {
		return nil
	}
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return err
	}
	_, err = r.db.Pool().Exec(ctx,
		`delete from identity.user_files where id = $1 and owner_profile_id = $2`,
		fid, uid,
	)
	return err
}

// DeleteUserFileReturningKey atomically deletes one of ownerID's
// identity.user_files rows and returns its storage key when a row was deleted.
func (r *Repository) DeleteUserFileReturningKey(ctx context.Context, fileID, ownerID string) (string, bool, error) {
	return r.deleteUserFileReturningKey(ctx, r.db.Pool(), fileID, ownerID)
}

// DeleteUserFileTx deletes one of ownerID's identity.user_files rows inside tx
// and returns its storage key when a row was deleted.
func (r *Repository) DeleteUserFileTx(ctx context.Context, tx pgx.Tx, fileID, ownerID string) (string, bool, error) {
	return r.deleteUserFileReturningKey(ctx, tx, fileID, ownerID)
}

func (r *Repository) deleteUserFileReturningKey(ctx context.Context, q database.DBTX, fileID, ownerID string) (string, bool, error) {
	fid, ok := database.ResourceUUID(fileID)
	if !ok {
		return "", false, nil
	}
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return "", false, err
	}
	var key string
	err = q.QueryRow(ctx, `
		delete from identity.user_files
		where id = $1 and owner_profile_id = $2
		returning storage_key`,
		fid, uid,
	).Scan(&key)
	if database.IsNoRows(err) {
		return "", false, nil
	}
	if err != nil {
		return "", false, err
	}
	return key, true, nil
}

// ListUserFileKeysByOwner lists every storage_key owned by ownerID.
func (r *Repository) ListUserFileKeysByOwner(ctx context.Context, ownerID string) ([]string, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	rows, err := r.db.Pool().Query(ctx,
		`select storage_key from identity.user_files where owner_profile_id = $1 order by created_at`,
		uid,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var keys []string
	for rows.Next() {
		var key string
		if err := rows.Scan(&key); err != nil {
			return nil, err
		}
		keys = append(keys, key)
	}
	return keys, rows.Err()
}

// ListUserFilesByPurposeBefore pages identity.user_files rows matching purpose
// created before before, ordered by ID after afterID.
func (r *Repository) ListUserFilesByPurposeBefore(
	ctx context.Context,
	purpose string,
	before time.Time,
	afterID string,
	limit int,
) ([]UserFile, error) {
	if limit <= 0 || limit > 500 {
		limit = 100
	}
	var after pgtype.UUID
	if trimmed := strings.TrimSpace(afterID); trimmed != "" {
		uid, ok := database.ResourceUUID(trimmed)
		if !ok {
			return nil, nil
		}
		after = uid
	}
	rows, err := r.db.Pool().Query(ctx, `
		select id::text, owner_profile_id::text, purpose, storage_key,
		       file_name, content_type, size_bytes, sha256, created_at
		from identity.user_files
		where purpose = $1
		  and created_at < $2
		  and ($3::uuid is null or id > $3::uuid)
		order by id
		limit $4`,
		purpose, before.UTC(), after, limit,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []UserFile
	for rows.Next() {
		var file UserFile
		var createdAt pgtype.Timestamptz
		if err := rows.Scan(
			&file.ID, &file.OwnerProfileID, &file.Purpose, &file.StorageKey,
			&file.FileName, &file.ContentType, &file.SizeBytes, &file.SHA256, &createdAt,
		); err != nil {
			return nil, err
		}
		file.CreatedAt = database.PgTimestamptzTime(createdAt)
		out = append(out, file)
	}
	return out, rows.Err()
}

// PurgeExpiredUserFile deletes one expired identity.user_files row idempotently.
func (r *Repository) PurgeExpiredUserFile(ctx context.Context, fileID, purpose string, before time.Time) (bool, error) {
	return r.LockAndPurgeUserFile(ctx, fileID, purpose, before, func(context.Context, pgx.Tx, UserFile) (bool, error) {
		return true, nil
	})
}

// LockAndPurgeUserFile locks a single identity.user_files row FOR UPDATE SKIP LOCKED
// in a Read Committed transaction, lets checkAndRemove verify foreign references
// and delete the backing object, and removes the metadata row only if allowed.
func (r *Repository) LockAndPurgeUserFile(
	ctx context.Context,
	fileID, purpose string,
	before time.Time,
	checkAndRemove func(ctx context.Context, tx pgx.Tx, file UserFile) (bool, error),
) (bool, error) {
	fid, ok := database.ResourceUUID(fileID)
	if !ok {
		return false, nil
	}
	tx, err := r.db.Pool().BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted})
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	var file UserFile
	var createdAt pgtype.Timestamptz
	err = tx.QueryRow(ctx, `
		select id::text, owner_profile_id::text, purpose, storage_key,
		       file_name, content_type, size_bytes, sha256, created_at
		from identity.user_files
		where id = $1 and purpose = $2 and created_at < $3
		for update skip locked`,
		fid, purpose, before.UTC(),
	).Scan(
		&file.ID, &file.OwnerProfileID, &file.Purpose, &file.StorageKey,
		&file.FileName, &file.ContentType, &file.SizeBytes, &file.SHA256, &createdAt,
	)
	if database.IsNoRows(err) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	file.CreatedAt = database.PgTimestamptzTime(createdAt)

	shouldDelete, err := checkAndRemove(ctx, tx, file)
	if err != nil || !shouldDelete {
		return false, err
	}
	if _, err := tx.Exec(ctx, `delete from identity.user_files where id = $1`, fid); err != nil {
		return false, err
	}
	if err := tx.Commit(ctx); err != nil {
		return false, err
	}
	return true, nil
}
