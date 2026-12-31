package voiceclone

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/domains/career/voiceclone/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

type Store interface {
	CreateProfile(context.Context, string, string, string, string, string) (*VoiceProfile, error)
	ListProfiles(context.Context, string) ([]VoiceProfile, error)
	GetProfile(context.Context, string, string) (*VoiceProfile, error)
	MarkProfileReady(context.Context, string, string, string, int) (bool, error)
	MarkProfileFailed(context.Context, string, string, string) (bool, error)
	DeleteProfile(context.Context, string, string) (bool, error)
	CountActiveJobsForProfile(context.Context, string, string) (int, error)
	CreateJob(context.Context, string, string, string, string, string, *string) (*VoiceJob, error)
	GetJob(context.Context, string, string) (*VoiceJob, error)
	MarkJobRunning(context.Context, string, string) (bool, error)
	CompleteJob(context.Context, string, string, string, string) (bool, error)
	FailJob(context.Context, string, string, string) (bool, error)
	MarkCleanupPending(context.Context, string) error
}

type Repository struct {
	db *database.DB
	q  *sqlcgen.Queries
}

func NewRepository(db *database.DB) *Repository {
	return &Repository{db: db, q: sqlcgen.New(db.Pool())}
}

type JobCleanup struct {
	ID         string
	SamplePath string
}

func (r *Repository) ListJobsForCleanup(ctx context.Context) ([]JobCleanup, error) {
	rows, err := r.q.ListVoiceJobsForCleanup(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]JobCleanup, len(rows))
	for index, row := range rows {
		out[index] = JobCleanup{ID: database.PgUUIDString(row.ID), SamplePath: row.SamplePath}
	}
	return out, nil
}

func (r *Repository) FailInterruptedWork(ctx context.Context) error {
	return r.q.FailInterruptedVoiceWork(ctx)
}

// ListFailedJobsPendingCleanup returns terminal 'failed' jobs whose on-disk
// cleanup did not succeed the one time failJob tried it.
func (r *Repository) ListFailedJobsPendingCleanup(ctx context.Context) ([]JobCleanup, error) {
	rows, err := r.q.ListFailedVoiceJobsPendingCleanup(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]JobCleanup, len(rows))
	for index, row := range rows {
		out[index] = JobCleanup{ID: database.PgUUIDString(row.ID), SamplePath: row.SamplePath}
	}
	return out, nil
}

// ListProfileSamplePaths returns every stored profile's sample path in bounded
// keyset pages of 1000 so the orphan sweep gets the complete keep-set without
// holding one unbounded cursor open across large tables.
func (r *Repository) ListProfileSamplePaths(ctx context.Context) ([]string, error) {
	const pageSize = 1000
	var out []string
	var cursor pgtype.UUID
	for {
		rows, err := r.db.Pool().Query(ctx, `
			select id, sample_path
			from video.voice_profiles
			where ($1::uuid is null or id > $1::uuid)
			order by id asc
			limit $2
		`, cursor, pageSize)
		if err != nil {
			return nil, err
		}
		pageCount := 0
		for rows.Next() {
			var id pgtype.UUID
			var samplePath string
			if err := rows.Scan(&id, &samplePath); err != nil {
				rows.Close()
				return nil, err
			}
			out = append(out, samplePath)
			cursor = id
			pageCount++
		}
		if err := rows.Err(); err != nil {
			rows.Close()
			return nil, err
		}
		rows.Close()
		if pageCount < pageSize {
			break
		}
	}
	return out, nil
}

// MarkCleanupPending flags a job so ListFailedJobsPendingCleanup retries its
// on-disk cleanup on the next recovery pass.
func (r *Repository) MarkCleanupPending(ctx context.Context, id string) error {
	uid, err := parseID(id)
	if err != nil {
		return err
	}
	return r.q.MarkVoiceJobCleanupPending(ctx, uid)
}

// ClearCleanupPending un-flags a job once its on-disk cleanup has succeeded.
func (r *Repository) ClearCleanupPending(ctx context.Context, id string) error {
	uid, err := parseID(id)
	if err != nil {
		return err
	}
	return r.q.ClearVoiceJobCleanupPending(ctx, uid)
}

func parseID(id string) (pgtype.UUID, error) {
	value, err := database.ParseUUID(id)
	if err != nil {
		return pgtype.UUID{}, fmt.Errorf("%w: %w", ErrInvalidID, err)
	}
	return value, nil
}

func requiredText(value string) pgtype.Text {
	return pgtype.Text{String: value, Valid: true}
}

func optionalText(value *string) pgtype.Text {
	return database.OptionalText(value)
}

// CreateProfile stores a profile unless the owner already holds
// maxProfilesPerOwner, in which case it returns ErrTooManyProfiles.
//
// The count and the insert share one transaction under a per-owner advisory
// lock, so a burst of concurrent uploads queues up and each sees its
// predecessors' rows. A count in one request and an insert in another let every
// request in the burst read the same count and all insert. As in CreateJob the
// lock and the count are separate statements, so a waiter gets a fresh snapshot;
// the key is namespaced so profile uploads never wait on job creation, which
// locks the bare owner key.
func (r *Repository) CreateProfile(
	ctx context.Context,
	ownerKey, name, samplePath, sampleMIME, consentVersion string,
) (*VoiceProfile, error) {
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	queries := r.q.WithTx(tx)
	if err := queries.LockVoiceJobOwner(ctx, "voice-profile:"+ownerKey); err != nil {
		return nil, err
	}
	var existing int
	if err := tx.QueryRow(ctx,
		`select count(*) from video.voice_profiles where owner_key = $1`, ownerKey,
	).Scan(&existing); err != nil {
		return nil, err
	}
	if existing >= maxProfilesPerOwner {
		return nil, ErrTooManyProfiles
	}
	row, err := queries.CreateVoiceProfile(ctx, sqlcgen.CreateVoiceProfileParams{
		OwnerKey: ownerKey, Name: name, SamplePath: samplePath, SampleMime: requiredText(sampleMIME),
		ConsentVersion: requiredText(consentVersion),
	})
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	profile := voiceProfileFromRow(row)
	return &profile, nil
}

func (r *Repository) ListProfiles(ctx context.Context, ownerKey string) ([]VoiceProfile, error) {
	rows, err := r.q.ListVoiceProfilesByOwner(ctx, ownerKey)
	if err != nil {
		return nil, err
	}
	out := make([]VoiceProfile, len(rows))
	for i := range rows {
		out[i] = voiceProfileFromRow(rows[i])
	}
	return out, nil
}

func (r *Repository) GetProfile(ctx context.Context, id, ownerKey string) (*VoiceProfile, error) {
	uid, err := parseID(id)
	if err != nil {
		return nil, err
	}
	row, err := r.q.GetVoiceProfileByIDForOwner(ctx, sqlcgen.GetVoiceProfileByIDForOwnerParams{
		ID: uid, OwnerKey: ownerKey,
	})
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	profile := voiceProfileFromRow(row)
	return &profile, nil
}

func (r *Repository) MarkProfileReady(
	ctx context.Context,
	id, ownerKey, artifactPath string,
	durationMS int,
) (bool, error) {
	uid, err := parseID(id)
	if err != nil {
		return false, err
	}
	affected, err := r.q.MarkVoiceProfileReady(ctx, sqlcgen.MarkVoiceProfileReadyParams{
		ArtifactPath: requiredText(artifactPath),
		DurationMs:   pgtype.Int4{Int32: int32(durationMS), Valid: true},
		ID:           uid,
		OwnerKey:     ownerKey,
	})
	return affected > 0, err
}

func (r *Repository) MarkProfileFailed(
	ctx context.Context,
	id, ownerKey, message string,
) (bool, error) {
	uid, err := parseID(id)
	if err != nil {
		return false, err
	}
	affected, err := r.q.MarkVoiceProfileFailed(ctx, sqlcgen.MarkVoiceProfileFailedParams{
		Error: requiredText(message), ID: uid, OwnerKey: ownerKey,
	})
	return affected > 0, err
}

type profileDeleterReturningPath interface {
	DeleteProfileReturningSamplePath(ctx context.Context, id, ownerKey string) (samplePath string, deleted bool, err error)
}

func (r *Repository) DeleteProfile(ctx context.Context, id, ownerKey string) (bool, error) {
	uid, err := parseID(id)
	if err != nil {
		return false, err
	}
	affected, err := r.q.DeleteVoiceProfile(ctx, sqlcgen.DeleteVoiceProfileParams{
		ID: uid, OwnerKey: ownerKey,
	})
	return affected > 0, err
}

// DeleteProfileReturningSamplePath atomically deletes the profile row and
// returns its stored sample_path so local file cleanup runs after DB commit.
func (r *Repository) DeleteProfileReturningSamplePath(ctx context.Context, id, ownerKey string) (string, bool, error) {
	uid, err := parseID(id)
	if err != nil {
		return "", false, err
	}
	var samplePath string
	err = r.db.Pool().QueryRow(ctx, `
		delete from video.voice_profiles
		where id = $1 and owner_key = $2
		returning sample_path`, uid, ownerKey).Scan(&samplePath)
	if database.IsNoRows(err) {
		return "", false, nil
	}
	if err != nil {
		return "", false, err
	}
	return samplePath, true, nil
}

func (r *Repository) CountActiveJobsForProfile(ctx context.Context, profileID, ownerKey string) (int, error) {
	uid, err := parseID(profileID)
	if err != nil {
		return 0, err
	}
	count, err := r.q.CountActiveVoiceJobsForProfile(
		ctx,
		sqlcgen.CountActiveVoiceJobsForProfileParams{ProfileID: uid, OwnerKey: ownerKey},
	)
	return int(count), err
}

func (r *Repository) CreateJob(
	ctx context.Context,
	id, ownerKey, profileID, mode, text string,
	sourceAudioPath *string,
) (*VoiceJob, error) {
	jobUUID, err := parseID(id)
	if err != nil {
		return nil, err
	}
	profileUUID, err := parseID(profileID)
	if err != nil {
		return nil, err
	}
	var textValue *string
	if text != "" {
		textValue = &text
	}
	// Keep lock acquisition and counting in separate statements so a waiter gets a fresh snapshot.
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	queries := r.q.WithTx(tx)
	if err := queries.LockVoiceJobOwner(ctx, "voice-job:"+ownerKey); err != nil {
		return nil, err
	}
	active, err := queries.CountActiveVoiceJobsForOwner(ctx, ownerKey)
	if err != nil {
		return nil, err
	}
	if active >= maxActiveJobsPerOwner {
		return nil, ErrTooManyActiveJobs
	}
	row, err := queries.CreateVoiceJob(ctx, sqlcgen.CreateVoiceJobParams{
		ID:              jobUUID,
		OwnerKey:        ownerKey,
		ProfileID:       profileUUID,
		Mode:            mode,
		Text:            optionalText(textValue),
		SourceAudioPath: optionalText(sourceAudioPath),
	})
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	job := voiceJobFromRow(row)
	return &job, nil
}

func (r *Repository) GetJob(ctx context.Context, id, ownerKey string) (*VoiceJob, error) {
	uid, err := parseID(id)
	if err != nil {
		return nil, err
	}
	row, err := r.q.GetVoiceJobByIDForOwner(ctx, sqlcgen.GetVoiceJobByIDForOwnerParams{
		ID: uid, OwnerKey: ownerKey,
	})
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	job := voiceJobFromRow(row)
	return &job, nil
}

func (r *Repository) MarkJobRunning(ctx context.Context, id, ownerKey string) (bool, error) {
	uid, err := parseID(id)
	if err != nil {
		return false, err
	}
	affected, err := r.q.MarkVoiceJobRunning(ctx, sqlcgen.MarkVoiceJobRunningParams{
		ID: uid, OwnerKey: ownerKey,
	})
	return affected > 0, err
}

func (r *Repository) CompleteJob(
	ctx context.Context,
	id, ownerKey, outputPath, outputMIME string,
) (bool, error) {
	uid, err := parseID(id)
	if err != nil {
		return false, err
	}
	affected, err := r.q.CompleteVoiceJob(ctx, sqlcgen.CompleteVoiceJobParams{
		OutputPath: requiredText(outputPath),
		OutputMime: requiredText(outputMIME),
		ID:         uid,
		OwnerKey:   ownerKey,
	})
	return affected > 0, err
}

func (r *Repository) FailJob(ctx context.Context, id, ownerKey, message string) (bool, error) {
	uid, err := parseID(id)
	if err != nil {
		return false, err
	}
	affected, err := r.q.FailVoiceJob(ctx, sqlcgen.FailVoiceJobParams{
		Error: requiredText(message), ID: uid, OwnerKey: ownerKey,
	})
	return affected > 0, err
}

func voiceProfileFromRow(row sqlcgen.VideoVoiceProfile) VoiceProfile {
	profile := VoiceProfile{
		ID:           database.PgUUIDString(row.ID),
		OwnerKey:     row.OwnerKey,
		Name:         row.Name,
		SamplePath:   row.SamplePath,
		ArtifactPath: database.PgTextString(row.ArtifactPath),
		SampleMIME:   database.PgTextString(row.SampleMime),
		Status:       row.Status,
		Error:        database.PgTextString(row.Error),
		CreatedAt:    database.PgTimestamptzTime(row.CreatedAt),
		UpdatedAt:    database.PgTimestamptzTime(row.UpdatedAt),
	}
	if row.DurationMs.Valid {
		value := int(row.DurationMs.Int32)
		profile.DurationMS = &value
	}
	profile.ConsentVersion = database.PgTextString(row.ConsentVersion)
	if row.ConsentAt.Valid {
		consentAt := database.PgTimestamptzTime(row.ConsentAt)
		profile.ConsentAt = &consentAt
	}
	return profile
}

func voiceJobFromRow(row sqlcgen.VideoVoiceJob) VoiceJob {
	return VoiceJob{
		ID:              database.PgUUIDString(row.ID),
		OwnerKey:        row.OwnerKey,
		ProfileID:       database.PgUUIDString(row.ProfileID),
		Mode:            row.Mode,
		Text:            database.PgTextString(row.Text),
		SourceAudioPath: database.PgTextString(row.SourceAudioPath),
		OutputPath:      database.PgTextString(row.OutputPath),
		OutputMIME:      database.PgTextString(row.OutputMime),
		Status:          row.Status,
		Error:           database.PgTextString(row.Error),
		CreatedAt:       database.PgTimestamptzTime(row.CreatedAt),
		UpdatedAt:       database.PgTimestamptzTime(row.UpdatedAt),
	}
}
