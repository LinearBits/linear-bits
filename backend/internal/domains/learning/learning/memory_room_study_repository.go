package learning

import (
	"context"
	"encoding/json"
	"errors"
	"sort"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

func errMemoryRoomStudyStoreUnavailable() error {
	return errors.New("memory room study store unavailable")
}

// ListMemoryRoomStudy returns everything the caller owns, tombstones included:
// a device merging unpushed work needs to know a row was cleared elsewhere, or
// it would push the stale copy straight back. The per-profile ceilings the
// writer enforces are what bound this read, so the limits here never truncate.
func (r *Repository) ListMemoryRoomStudy(ctx context.Context, ownerID string) (MemoryRoomStudyDTO, error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return MemoryRoomStudyDTO{}, errMemoryRoomStudyStoreUnavailable()
	}
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return MemoryRoomStudyDTO{}, err
	}
	out := MemoryRoomStudyDTO{
		Notes:  []MemoryRoomStudyNoteDTO{},
		Recall: []MemoryRoomRecallAttemptDTO{},
		Drills: []MemoryRoomDrillScoreDTO{},
	}
	tx, err := r.db.Pool().BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return MemoryRoomStudyDTO{}, err
	}
	defer tx.Rollback(ctx)

	noteRows, err := tx.Query(ctx, `
select item_id, body, updated_at, deleted_at is not null
from public.memory_room_study_notes
where profile_id = $1
order by item_id
limit $2`, uid, maxMemoryRoomStudyNotes)
	if err != nil {
		return MemoryRoomStudyDTO{}, err
	}
	for noteRows.Next() {
		var note MemoryRoomStudyNoteDTO
		var updatedAt time.Time
		if err := noteRows.Scan(&note.ItemID, &note.Body, &updatedAt, &note.Deleted); err != nil {
			noteRows.Close()
			return MemoryRoomStudyDTO{}, err
		}
		note.UpdatedAt = updatedAt.UTC()
		out.Notes = append(out.Notes, note)
	}
	noteRows.Close()
	if err := noteRows.Err(); err != nil {
		return MemoryRoomStudyDTO{}, err
	}

	recallRows, err := tx.Query(ctx, `
select item_id, attempt_at, grades::text, updated_at, deleted_at is not null
from public.memory_room_recall_attempts
where profile_id = $1
order by item_id, attempt_at
limit $2`, uid, maxMemoryRoomStudyRecallRows)
	if err != nil {
		return MemoryRoomStudyDTO{}, err
	}
	for recallRows.Next() {
		var attempt MemoryRoomRecallAttemptDTO
		var grades string
		var updatedAt time.Time
		if err := recallRows.Scan(
			&attempt.ItemID, &attempt.At, &grades, &updatedAt, &attempt.Deleted,
		); err != nil {
			recallRows.Close()
			return MemoryRoomStudyDTO{}, err
		}
		attempt.UpdatedAt = updatedAt.UTC()
		attempt.Grades = decodeMemoryRoomRecallGrades(grades)
		out.Recall = append(out.Recall, attempt)
	}
	recallRows.Close()
	if err := recallRows.Err(); err != nil {
		return MemoryRoomStudyDTO{}, err
	}

	drillRows, err := tx.Query(ctx, `
select item_id, score_at, kind, score, rounds, elapsed_ms
from public.memory_room_drill_scores
where profile_id = $1
order by item_id, score_at, kind
limit $2`, uid, maxMemoryRoomStudyDrillRows)
	if err != nil {
		return MemoryRoomStudyDTO{}, err
	}
	for drillRows.Next() {
		var score MemoryRoomDrillScoreDTO
		var rounds int32
		var ms pgtype.Float8
		if err := drillRows.Scan(
			&score.ItemID, &score.At, &score.Kind, &score.Score, &rounds, &ms,
		); err != nil {
			drillRows.Close()
			return MemoryRoomStudyDTO{}, err
		}
		score.Rounds = int(rounds)
		if ms.Valid {
			value := ms.Float64
			score.Ms = &value
		}
		out.Drills = append(out.Drills, score)
	}
	drillRows.Close()
	if err := drillRows.Err(); err != nil {
		return MemoryRoomStudyDTO{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return MemoryRoomStudyDTO{}, err
	}
	return out, nil
}

// A malformed value can only come from something that bypassed this package —
// the column is written exclusively by marshalling a validated slice — so it
// degrades to "no grades" rather than failing the learner's whole pull.
func decodeMemoryRoomRecallGrades(raw string) []*string {
	grades := []*string{}
	if raw == "" {
		return grades
	}
	if err := json.Unmarshal([]byte(raw), &grades); err != nil || grades == nil {
		return []*string{}
	}
	return grades
}

// UpsertMemoryRoomStudy merges one push into the caller's rows in a single
// transaction. Every statement carries the owner predicate; rows are expected
// to be validated and de-duplicated by key (normalizeMemoryRoomStudy).
func (r *Repository) UpsertMemoryRoomStudy(
	ctx context.Context, ownerID string, study MemoryRoomStudyDTO,
) error {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return errMemoryRoomStudyStoreUnavailable()
	}
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return err
	}
	if study.rows() == 0 {
		return nil
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	// Two devices pushing at once would otherwise take the same row locks in
	// different orders and deadlock, and the prune below could race an insert.
	if _, err := tx.Exec(
		ctx,
		`select pg_advisory_xact_lock(hashtextextended($1, 0))`,
		"linear-pad:memory-room-study:"+ownerID,
	); err != nil {
		return err
	}
	if err := upsertMemoryRoomStudyNotes(ctx, tx, uid, study.Notes); err != nil {
		return err
	}
	if err := upsertMemoryRoomRecallAttempts(ctx, tx, uid, study.Recall); err != nil {
		return err
	}
	if err := insertMemoryRoomDrillScores(ctx, tx, uid, study.Drills); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func upsertMemoryRoomStudyNotes(
	ctx context.Context, tx pgx.Tx, uid pgtype.UUID, notes []MemoryRoomStudyNoteDTO,
) error {
	if len(notes) == 0 {
		return nil
	}
	itemIDs := make([]string, len(notes))
	bodies := make([]string, len(notes))
	updatedAts := make([]time.Time, len(notes))
	deleted := make([]bool, len(notes))
	for i, note := range notes {
		itemIDs[i] = note.ItemID
		bodies[i] = note.Body
		updatedAts[i] = note.UpdatedAt
		deleted[i] = note.Deleted
	}
	// Last write wins on the client's own clock, strictly: an equal stamp keeps
	// the stored row, which is the tie the client's merge also gives the server.
	// The same guard orders a tombstone against an edit, so a note cleared on one
	// device stays cleared unless it was rewritten LATER somewhere else.
	if _, err := tx.Exec(ctx, `
insert into public.memory_room_study_notes (profile_id, item_id, body, updated_at, deleted_at)
select $1, t.item_id, t.body, t.updated_at, case when t.deleted then t.updated_at end
from unnest($2::text[], $3::text[], $4::timestamptz[], $5::boolean[])
  as t(item_id, body, updated_at, deleted)
on conflict (profile_id, item_id) do update
set body = excluded.body,
    updated_at = excluded.updated_at,
    deleted_at = excluded.deleted_at
where excluded.updated_at > memory_room_study_notes.updated_at`,
		uid, itemIDs, bodies, updatedAts, deleted,
	); err != nil {
		return err
	}
	// Over the ceiling, tombstones go first and then the notes untouched longest
	// — the same eviction order the client's own room cap uses.
	_, err := tx.Exec(ctx, `
delete from public.memory_room_study_notes n
using (
  select item_id
  from public.memory_room_study_notes
  where profile_id = $1
  order by (deleted_at is null) desc, updated_at desc, item_id
  offset $2
) doomed
where n.profile_id = $1 and n.item_id = doomed.item_id`,
		uid, maxMemoryRoomStudyNotes,
	)
	return err
}

func upsertMemoryRoomRecallAttempts(
	ctx context.Context, tx pgx.Tx, uid pgtype.UUID, attempts []MemoryRoomRecallAttemptDTO,
) error {
	if len(attempts) == 0 {
		return nil
	}
	itemIDs := make([]string, len(attempts))
	ats := make([]int64, len(attempts))
	grades := make([]string, len(attempts))
	updatedAts := make([]time.Time, len(attempts))
	deleted := make([]bool, len(attempts))
	for i, attempt := range attempts {
		encoded, err := json.Marshal(attempt.Grades)
		if err != nil {
			return err
		}
		if attempt.Grades == nil {
			encoded = []byte("[]")
		}
		itemIDs[i] = attempt.ItemID
		ats[i] = attempt.At
		grades[i] = string(encoded)
		updatedAts[i] = attempt.UpdatedAt
		deleted[i] = attempt.Deleted
	}
	if _, err := tx.Exec(ctx, `
insert into public.memory_room_recall_attempts
  (profile_id, item_id, attempt_at, grades, updated_at, deleted_at)
select $1, t.item_id, t.attempt_at, t.grades::jsonb, t.updated_at,
       case when t.deleted then t.updated_at end
from unnest($2::text[], $3::bigint[], $4::text[], $5::timestamptz[], $6::boolean[])
  as t(item_id, attempt_at, grades, updated_at, deleted)
on conflict (profile_id, item_id, attempt_at) do update
set grades = excluded.grades,
    updated_at = excluded.updated_at,
    deleted_at = excluded.deleted_at
where excluded.updated_at > memory_room_recall_attempts.updated_at`,
		uid, itemIDs, ats, grades, updatedAts, deleted,
	); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `
delete from public.memory_room_recall_attempts a
using (
  select item_id, attempt_at,
         row_number() over (partition by item_id order by attempt_at desc) as rn
  from public.memory_room_recall_attempts
  where profile_id = $1 and item_id = any($2::text[])
) ranked
where a.profile_id = $1
  and a.item_id = ranked.item_id
  and a.attempt_at = ranked.attempt_at
  and ranked.rn > $3`,
		uid, distinctMemoryRoomStudyItems(itemIDs), maxMemoryRoomStudyRowsPerItem,
	); err != nil {
		return err
	}
	_, err := tx.Exec(ctx, `
delete from public.memory_room_recall_attempts a
using (
  select item_id, attempt_at
  from public.memory_room_recall_attempts
  where profile_id = $1
  order by attempt_at desc, item_id
  offset $2
) doomed
where a.profile_id = $1
  and a.item_id = doomed.item_id
  and a.attempt_at = doomed.attempt_at`,
		uid, maxMemoryRoomStudyRecallRows,
	)
	return err
}

func insertMemoryRoomDrillScores(
	ctx context.Context, tx pgx.Tx, uid pgtype.UUID, scores []MemoryRoomDrillScoreDTO,
) error {
	if len(scores) == 0 {
		return nil
	}
	itemIDs := make([]string, len(scores))
	kinds := make([]string, len(scores))
	ats := make([]int64, len(scores))
	values := make([]float64, len(scores))
	rounds := make([]int32, len(scores))
	elapsed := make([]pgtype.Float8, len(scores))
	for i, score := range scores {
		itemIDs[i] = score.ItemID
		kinds[i] = score.Kind
		ats[i] = score.At
		values[i] = score.Score
		rounds[i] = int32(score.Rounds)
		if score.Ms != nil {
			elapsed[i] = pgtype.Float8{Float64: *score.Ms, Valid: true}
		}
	}
	// A drill score never changes after it is filed, so a replayed push is a
	// no-op rather than a merge.
	if _, err := tx.Exec(ctx, `
insert into public.memory_room_drill_scores
  (profile_id, item_id, kind, score_at, score, rounds, elapsed_ms)
select $1, t.item_id, t.kind, t.score_at, t.score, t.rounds, t.elapsed_ms
from unnest($2::text[], $3::text[], $4::bigint[], $5::double precision[], $6::integer[],
            $7::double precision[])
  as t(item_id, kind, score_at, score, rounds, elapsed_ms)
on conflict (profile_id, item_id, kind, score_at) do nothing`,
		uid, itemIDs, kinds, ats, values, rounds, elapsed,
	); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `
delete from public.memory_room_drill_scores d
using (
  select item_id, kind, score_at,
         row_number() over (partition by item_id order by score_at desc, kind) as rn
  from public.memory_room_drill_scores
  where profile_id = $1 and item_id = any($2::text[])
) ranked
where d.profile_id = $1
  and d.item_id = ranked.item_id
  and d.kind = ranked.kind
  and d.score_at = ranked.score_at
  and ranked.rn > $3`,
		uid, distinctMemoryRoomStudyItems(itemIDs), maxMemoryRoomStudyRowsPerItem,
	); err != nil {
		return err
	}
	_, err := tx.Exec(ctx, `
delete from public.memory_room_drill_scores d
using (
  select item_id, kind, score_at
  from public.memory_room_drill_scores
  where profile_id = $1
  order by score_at desc, item_id, kind
  offset $2
) doomed
where d.profile_id = $1
  and d.item_id = doomed.item_id
  and d.kind = doomed.kind
  and d.score_at = doomed.score_at`,
		uid, maxMemoryRoomStudyDrillRows,
	)
	return err
}

func distinctMemoryRoomStudyItems(itemIDs []string) []string {
	seen := make(map[string]struct{}, len(itemIDs))
	out := make([]string, 0, len(itemIDs))
	for _, id := range itemIDs {
		if _, ok := seen[id]; ok {
			continue
		}
		seen[id] = struct{}{}
		out = append(out, id)
	}
	sort.Strings(out)
	return out
}
