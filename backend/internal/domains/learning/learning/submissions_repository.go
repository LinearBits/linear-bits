package learning

import (
	"context"
	"errors"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

const submissionColumns = `
  s.id::text, s.problem_id, s.language, s.verdict, s.code,
  s.cases_passed, s.cases_total, s.runtime_ms, s.content_version, s.created_at`

// listSubmissionColumns keeps scanSubmission's shape but leaves code out: the
// history list never returns it (withoutCode), and each body can be 64 KB of
// TOAST the database would otherwise detoast and ship for nothing.
const listSubmissionColumns = `
  s.id::text, s.problem_id, s.language, s.verdict, ''::text,
  s.cases_passed, s.cases_total, s.runtime_ms, s.content_version, s.created_at`

func scanSubmission(row pgx.Row) (SubmissionDTO, error) {
	var (
		out       SubmissionDTO
		runtimeMs *int32
		createdAt pgtype.Timestamptz
	)
	err := row.Scan(
		&out.ID, &out.ProblemID, &out.Language, &out.Verdict, &out.Code,
		&out.CasesPassed, &out.CasesTotal, &runtimeMs, &out.ContentVersion, &createdAt,
	)
	if err != nil {
		return SubmissionDTO{}, err
	}
	if runtimeMs != nil {
		v := int(*runtimeMs)
		out.RuntimeMs = &v
	}
	out.CreatedAt = utc(createdAt)
	return out, nil
}

// sameSubmissionPayload distinguishes an idempotent retry from accidental reuse
// of a client-generated id. CreatedAt is excluded because the handler fills a
// missing client timestamp with the current server time on every retry.
func sameSubmissionPayload(a, b SubmissionDTO) bool {
	return a.ProblemID == b.ProblemID &&
		a.Language == b.Language &&
		a.Verdict == b.Verdict &&
		a.Code == b.Code &&
		a.CasesPassed == b.CasesPassed &&
		a.CasesTotal == b.CasesTotal &&
		sameOptionalInt(a.RuntimeMs, b.RuntimeMs) &&
		a.ContentVersion == b.ContentVersion
}

func sameOptionalInt(a, b *int) bool {
	if a == nil || b == nil {
		return a == nil && b == nil
	}
	return *a == *b
}

// InsertSubmission records one graded run. The id is client-generated so a
// retried push is a no-op rather than a duplicate row; a caller that supplies
// no (or a malformed) id gets a server-generated one.
func (r *Repository) InsertSubmission(
	ctx context.Context,
	ownerID string,
	in SubmissionDTO,
) (SubmissionDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return SubmissionDTO{}, err
	}
	id, err := database.ParseUUID(in.ID)
	if err != nil {
		id = pgtype.UUID{}
	}
	var runtimeMs *int32
	if in.RuntimeMs != nil {
		v := int32(*in.RuntimeMs)
		runtimeMs = &v
	}
	// The no-op `do update` returns the existing row so a replayed push answers
	// with the stored submission instead of an empty result the handler would
	// have to special-case. The `where` clause scopes the conflict resolution to
	// the owner: an id that belongs to somebody else updates nothing, returns
	// nothing, and surfaces as errSubmissionNotFound.
	row := r.db.Pool().QueryRow(ctx, `
with inserted as (
  insert into public.problem_submissions
    (id, profile_id, problem_id, language, verdict, code,
     cases_passed, cases_total, runtime_ms, content_version, created_at)
  values (coalesce($1::uuid, gen_random_uuid()), $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
  on conflict (id) do update set problem_id = public.problem_submissions.problem_id
  where public.problem_submissions.profile_id = excluded.profile_id
  returning *
)
select`+submissionColumns+`
from inserted s`,
		nullableUUID(id), uid, in.ProblemID, in.Language, in.Verdict, in.Code,
		int32(in.CasesPassed), int32(in.CasesTotal), runtimeMs, in.ContentVersion,
		in.CreatedAt,
	)
	stored, err := scanSubmission(row)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return SubmissionDTO{}, errSubmissionIDTaken
		}
		return SubmissionDTO{}, err
	}
	if id.Valid && !sameSubmissionPayload(stored, in) {
		return SubmissionDTO{}, errSubmissionIDTaken
	}
	return stored, nil
}

// ListSubmissions returns the owner's submissions newest-first, optionally
// narrowed to one problem and paged with a keyset cursor on created_at.
func (r *Repository) ListSubmissions(
	ctx context.Context,
	ownerID, problemID string,
	before time.Time,
	beforeID string,
	limit int,
) ([]SubmissionDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	if limit <= 0 || limit > maxLimit {
		limit = defaultLimit
	}
	var cursor *time.Time
	if !before.IsZero() {
		cursor = &before
	}
	// Half of the composite cursor. Empty means "no tie-break available", and the
	// predicate below then degrades to the old created_at-only comparison.
	var cursorID *string
	if cursor != nil && beforeID != "" {
		cursorID = &beforeID
	}
	rows, err := r.db.Pool().Query(ctx, `
select`+listSubmissionColumns+`
from public.problem_submissions s
where s.profile_id = $1
  and ($2::text = '' or s.problem_id = $2::text)
  and (
    $3::timestamptz is null
    or s.created_at < $3::timestamptz
    -- Rows sharing the cursor's instant are not past it; order them by id, which
    -- is the same tie-break the ORDER BY uses. Without this the page boundary
    -- landing inside a group of equal created_at dropped the rest of that group.
    or ($5::text is not null and s.created_at = $3::timestamptz and s.id::text < $5::text)
  )
order by s.created_at desc, s.id desc
limit $4`, uid, problemID, cursor, int32(limit), cursorID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]SubmissionDTO, 0, limit)
	for rows.Next() {
		item, err := scanSubmission(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

// GetSubmissionSummary is GetSubmission without the code body, for callers
// that only need the verdict and runtime.
func (r *Repository) GetSubmissionSummary(
	ctx context.Context,
	ownerID, id string,
) (SubmissionDTO, error) {
	return r.getSubmission(ctx, ownerID, id, listSubmissionColumns)
}

// GetSubmission returns one submission WITH its code. The profile_id predicate
// is the ownership check: another learner's id is indistinguishable from a
// nonexistent one.
func (r *Repository) GetSubmission(
	ctx context.Context,
	ownerID, id string,
) (SubmissionDTO, error) {
	return r.getSubmission(ctx, ownerID, id, submissionColumns)
}

func (r *Repository) getSubmission(
	ctx context.Context,
	ownerID, id, columns string,
) (SubmissionDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return SubmissionDTO{}, err
	}
	sid, err := database.ParseUUID(id)
	if err != nil {
		return SubmissionDTO{}, errSubmissionNotFound
	}
	row := r.db.Pool().QueryRow(ctx, `
select`+columns+`
from public.problem_submissions s
where s.profile_id = $1 and s.id = $2`, uid, sid)
	out, err := scanSubmission(row)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return SubmissionDTO{}, errSubmissionNotFound
		}
		return SubmissionDTO{}, err
	}
	return out, nil
}

// nullableUUID turns the zero UUID into a SQL NULL so coalesce() can fall back
// to gen_random_uuid().
func nullableUUID(u pgtype.UUID) any {
	if !u.Valid {
		return nil
	}
	return u
}

var _ SubmissionStore = (*Repository)(nil)
