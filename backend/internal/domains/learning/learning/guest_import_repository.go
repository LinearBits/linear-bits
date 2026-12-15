package learning

import (
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"slices"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

// ErrGuestImportIdempotencyConflict means the same Idempotency-Key was reused
// with a different request body.
var ErrGuestImportIdempotencyConflict = errors.New("idempotency key reused with a different body")

// ErrGuestImportAlreadyUsed means the account already merged a guest device.
// Guest import is a one-time migration: each import may raise every counter
// one soft-latch step, so a repeatable import (a fresh key each time) climbed
// type-along, progress counters and review reps a step per call.
var ErrGuestImportAlreadyUsed = errors.New("guest import already used")

// GuestSnapshot is a guest device's whole learner state, imported as one unit.
type GuestSnapshot struct {
	Progress          []ProblemProgressDTO
	Reviews           []ReviewCardDTO
	Notes             []NoteDTO
	Bookmarks         []string
	ProblemTags       []ProblemTagDTO
	Enrollments       []EnrollmentDTO
	Reads             []LessonReadDTO
	Assessments       []AssessmentResultDTO
	Activity          []ActivityDayDTO
	MemoryLanguage    *MemoryLanguageProgressDTO
	TypeAlong         []TypeAlongProgressDTO
	MemoryCards       []ProblemMemoryCardDTO
	MemoryRoomChoices []MemoryRoomChoiceDTO
}

// GuestSnapshotImporter is implemented by stores that can import a snapshot
// atomically. The handler falls back to per-section upserts without it.
type GuestSnapshotImporter interface {
	ImportGuestSnapshot(
		ctx context.Context,
		ownerID string,
		snapshot GuestSnapshot,
	) (map[string]int, error)
}

// GuestImportReplayStore is a durable Idempotency-Key store for guest import.
type GuestImportReplayStore interface {
	LookupGuestImportReplay(
		ctx context.Context,
		ownerID, key string,
	) (bodyHash string, payload map[string]any, found bool, err error)
}

// GuestSnapshotReplayImporter imports and records the replay row in one
// transaction so a lost race cannot double-merge learner state.
type GuestSnapshotReplayImporter interface {
	ImportGuestSnapshotWithReplay(
		ctx context.Context,
		ownerID string,
		snapshot GuestSnapshot,
		key, bodyHash string,
		payload map[string]any,
	) (counts map[string]int, replayed map[string]any, err error)
}

// ImportGuestSnapshot merges a guest snapshot in a single transaction. The
// section-by-section import it replaced committed each section separately, so a
// failure part-way through left the account holding some sections and not others
// with no way for the client to tell which.
type guestImportReplayClaim struct {
	Key      string
	BodyHash string
	Payload  map[string]any
}

func (r *Repository) ImportGuestSnapshot(
	ctx context.Context,
	ownerID string,
	snapshot GuestSnapshot,
) (map[string]int, error) {
	return r.importGuestSnapshot(ctx, ownerID, snapshot, nil)
}

// ImportGuestSnapshotWithReplay imports in one transaction and records the
// Idempotency-Key in the same commit. A unique-key collision rolls the import
// back; the handler then returns the winner's stored payload or 409.
func (r *Repository) ImportGuestSnapshotWithReplay(
	ctx context.Context,
	ownerID string,
	snapshot GuestSnapshot,
	key, bodyHash string,
	payload map[string]any,
) (counts map[string]int, replayed map[string]any, err error) {
	counts, err = r.importGuestSnapshot(ctx, ownerID, snapshot, &guestImportReplayClaim{
		Key: key, BodyHash: bodyHash, Payload: payload,
	})
	if err == nil {
		return counts, nil, nil
	}
	if !database.IsUniqueViolation(err) {
		return nil, nil, err
	}
	hash, stored, found, lookupErr := r.LookupGuestImportReplay(ctx, ownerID, key)
	if lookupErr != nil {
		return nil, nil, lookupErr
	}
	if !found {
		return nil, nil, err
	}
	if hash != bodyHash {
		return nil, nil, ErrGuestImportIdempotencyConflict
	}
	return nil, stored, nil
}

// LookupGuestImportReplay returns a prior guest-import response for this key.
func (r *Repository) LookupGuestImportReplay(
	ctx context.Context,
	ownerID, key string,
) (bodyHash string, payload map[string]any, found bool, err error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return "", nil, false, err
	}
	var raw []byte
	err = r.db.Pool().QueryRow(ctx, `
select body_hash, payload
  from public.learning_guest_import_replays
 where profile_id = $1 and idempotency_key = $2`, uid, key).Scan(&bodyHash, &raw)
	if err != nil {
		if database.IsNoRows(err) {
			return "", nil, false, nil
		}
		return "", nil, false, err
	}
	if len(raw) > 0 {
		if err := json.Unmarshal(raw, &payload); err != nil {
			return "", nil, false, err
		}
	}
	return bodyHash, payload, true, nil
}

func (r *Repository) importGuestSnapshot(
	ctx context.Context,
	ownerID string,
	snapshot GuestSnapshot,
	replay *guestImportReplayClaim,
) (map[string]int, error) {
	snapshot.Progress = withoutMemoryHouseProgress(snapshot.Progress)
	snapshot.Reviews = withoutMemoryHouseReviews(snapshot.Reviews)
	snapshot.MemoryCards = withoutMemoryHouseMemoryCards(snapshot.MemoryCards)
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	q := r.db.Q.WithTx(tx)

	if replay != nil && replay.Key != "" {
		if err := claimOnlyGuestImport(ctx, tx, uid, replay.Key); err != nil {
			return nil, err
		}
	}
	if err := latchGuestSnapshot(ctx, tx, uid, &snapshot); err != nil {
		return nil, err
	}

	counts := map[string]int{}
	type section struct {
		name string
		run  func() (int, error)
	}
	sections := []section{
		{"progress", func() (int, error) {
			out, err := upsertProgressRows(ctx, tx, uid, snapshot.Progress)
			return len(out), err
		}},
		{"reviews", func() (int, error) {
			out, err := upsertReviewRows(ctx, tx, uid, snapshot.Reviews)
			return len(out), err
		}},
		{"notes", func() (int, error) {
			out, err := upsertNoteRows(ctx, tx, uid, snapshot.Notes)
			return len(out), err
		}},
		{"bookmarks", func() (int, error) {
			// An import merges a guest device in; an empty list means "nothing to
			// bring over", never "clear what the account already has".
			if len(snapshot.Bookmarks) == 0 {
				return 0, nil
			}
			if err := lockLearnerSet(ctx, tx, "learner-bookmarks", ownerID); err != nil {
				return 0, err
			}
			return mergeBookmarkRows(ctx, q, uid, snapshot.Bookmarks)
		}},
		{"problemTags", func() (int, error) {
			if len(snapshot.ProblemTags) == 0 {
				return 0, nil
			}
			if err := lockLearnerSet(ctx, tx, "learner-problem-tags", ownerID); err != nil {
				return 0, err
			}
			return mergeProblemTagRows(ctx, tx, q, uid, snapshot.ProblemTags)
		}},
		{"enrollments", func() (int, error) {
			out, err := upsertEnrollmentRows(ctx, tx, uid, snapshot.Enrollments)
			return len(out), err
		}},
		{"reads", func() (int, error) {
			out, err := upsertReadRows(ctx, tx, uid, snapshot.Reads)
			return len(out), err
		}},
		{"assessments", func() (int, error) {
			out, err := upsertAssessmentRows(ctx, tx, uid, snapshot.Assessments)
			return len(out), err
		}},
		{"activity", func() (int, error) {
			out, err := upsertActivityRows(ctx, tx, uid, ownerID, snapshot.Activity)
			return len(out), err
		}},
		{"memoryLanguage", func() (int, error) {
			if snapshot.MemoryLanguage == nil {
				return 0, nil
			}
			return mergeMemoryLanguageProgress(ctx, tx, uid, *snapshot.MemoryLanguage)
		}},
		{"typeAlong", func() (int, error) {
			out, err := upsertTypeAlongRows(ctx, tx, uid, snapshot.TypeAlong)
			return len(out), err
		}},
		{"memoryCards", func() (int, error) {
			out, err := upsertProblemMemoryCardRows(ctx, tx, uid, snapshot.MemoryCards)
			return len(out), err
		}},
		{"memoryRoomChoices", func() (int, error) {
			out, err := upsertMemoryRoomChoiceRows(ctx, tx, uid, snapshot.MemoryRoomChoices)
			return len(out), err
		}},
	}
	for _, s := range sections {
		n, err := s.run()
		if err != nil {
			return nil, err
		}
		if n > 0 {
			counts[s.name] = n
		}
	}
	if replay != nil && replay.Key != "" && replay.BodyHash != "" {
		if replay.Payload == nil {
			replay.Payload = map[string]any{}
		}
		for section, n := range counts {
			replay.Payload[section] = n
		}
		raw, err := json.Marshal(replay.Payload)
		if err != nil {
			return nil, err
		}
		if _, err := tx.Exec(ctx, `
insert into public.learning_guest_import_replays (
  profile_id, idempotency_key, body_hash, payload
) values ($1, $2, $3, $4::jsonb)`, uid, replay.Key, replay.BodyHash, raw); err != nil {
			return nil, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return counts, nil
}

/* --------------------------------------------------------------------------
   Transaction-scoped section writers. Each Upsert* repository method wraps one
   of these in its own transaction; ImportGuestSnapshot runs them all in one.
   Writes are pipelined via pgx.Batch so a large guest import is one round-trip
   per section instead of one per row.
   -------------------------------------------------------------------------- */

func upsertProgressRows(
	ctx context.Context,
	conn postgres.BatchSender,
	uid pgtype.UUID,
	items []ProblemProgressDTO,
) ([]ProblemProgressDTO, error) {
	// Every passed row also upserts the shared problem_stats_dirty row for its
	// problem (trigger mark_problem_stats_dirty), so two learners writing the
	// same problems in different orders deadlocked (40P01 on guest import).
	// Writing in problem_id order gives every writer the same lock order; the
	// answer keeps the caller's order.
	order := make([]int, len(items))
	for i := range order {
		order[i] = i
	}
	slices.SortStableFunc(order, func(a, b int) int {
		return cmp.Compare(items[a].ProblemID, items[b].ProblemID)
	})
	args := make([]postgres.UpsertProblemProgressParams, 0, len(items))
	for _, i := range order {
		it := items[i]
		args = append(args, postgres.UpsertProblemProgressParams{
			ProfileID:        uid,
			ProblemID:        it.ProblemID,
			Attempts:         int32(it.Attempts),
			Correct:          int32(it.Correct),
			Streak:           int32(it.Streak),
			BestStreak:       int32(it.BestStreak),
			Mastered:         it.Mastered,
			RunPassed:        it.RunPassed,
			RunPassedVersion: it.RunPassedVersion,
			RunPassedAt:      pgTimePtr(it.RunPassedAt),
			LastAttemptAt:    pgTimePtr(it.LastAttemptAt),
			DojoLevels:       normalizeDojoLevels(it.ProblemID, it.DojoLevels),
		})
	}
	rows, err := postgres.UpsertProblemProgressBatch(ctx, conn, args)
	if err != nil {
		return nil, err
	}
	out := make([]ProblemProgressDTO, len(rows))
	for k, row := range rows {
		out[order[k]] = progressFromUpsert(row)
	}
	return out, nil
}

func upsertReviewRows(
	ctx context.Context,
	conn postgres.BatchSender,
	uid pgtype.UUID,
	cards []ReviewCardDTO,
) ([]ReviewCardDTO, error) {
	args := make([]postgres.UpsertReviewCardParams, 0, len(cards))
	for _, c := range cards {
		args = append(args, postgres.UpsertReviewCardParams{
			ProfileID:    uid,
			ProblemID:    c.ProblemID,
			Due:          pgTime(c.Due),
			IntervalDays: int32(c.IntervalDays),
			Reps:         int32(c.Reps),
			Fsrs:         jsonbIn(c.Fsrs),
		})
	}
	rows, err := postgres.UpsertReviewCardBatch(ctx, conn, args)
	if err != nil {
		return nil, err
	}
	out := make([]ReviewCardDTO, len(rows))
	for i, row := range rows {
		out[i] = reviewFromUpsert(row)
	}
	return out, nil
}

func upsertNoteRows(
	ctx context.Context,
	conn postgres.BatchSender,
	uid pgtype.UUID,
	notes []NoteDTO,
) ([]NoteDTO, error) {
	args := make([]postgres.UpsertNoteParams, 0, len(notes))
	for _, n := range notes {
		updated := n.UpdatedAt
		if updated.IsZero() {
			updated = time.Now()
		}
		args = append(args, postgres.UpsertNoteParams{
			ProfileID: uid,
			ItemID:    n.ItemID,
			Kind:      normalizeNoteKind(n.Kind),
			Body:      n.Body,
			UpdatedAt: pgTime(updated),
		})
	}
	rows, err := postgres.UpsertNoteBatch(ctx, conn, args)
	if err != nil {
		return nil, err
	}
	out := make([]NoteDTO, len(rows))
	for i, row := range rows {
		out[i] = noteFromUpsert(row)
	}
	return out, nil
}

// mergeBookmarkRows unions itemIDs into the owner's existing bookmarks. Import
// carries one guest device's partial list, so replacing the account's set with
// it wiped bookmarks saved from every other device.
func mergeBookmarkRows(
	ctx context.Context,
	q *postgres.Queries,
	uid pgtype.UUID,
	itemIDs []string,
) (int, error) {
	existingRows, err := q.ListBookmarks(ctx, postgres.ListBookmarksParams{
		ProfileID: uid,
		Lim:       maxBookmarks,
	})
	if err != nil {
		return 0, err
	}
	held := make(map[string]bool, len(existingRows))
	for _, id := range existingRows {
		held[id] = true
	}
	seen := make(map[string]bool, len(itemIDs))
	unique := make([]string, 0, len(itemIDs))
	for _, id := range itemIDs {
		if id == "" || seen[id] || held[id] {
			continue
		}
		if len(held)+len(unique) >= maxBookmarks {
			break
		}
		seen[id] = true
		unique = append(unique, id)
	}
	if len(unique) > 0 {
		if err := q.InsertBookmarks(ctx, postgres.InsertBookmarksParams{
			ProfileID: uid,
			ItemIds:   unique,
		}); err != nil {
			return 0, err
		}
	}
	return len(unique), nil
}

func replaceProblemTagRows(
	ctx context.Context,
	conn postgres.BatchSender,
	q *postgres.Queries,
	uid pgtype.UUID,
	items []ProblemTagDTO,
) (int, error) {
	if err := q.DeleteProblemTagsForOwner(ctx, uid); err != nil {
		return 0, err
	}
	args := make([]postgres.UpsertProblemTagParams, 0, len(items))
	for _, item := range items {
		args = append(args, postgres.UpsertProblemTagParams{
			ProfileID: uid,
			ItemID:    item.ItemID,
			Tags:      item.Tags,
		})
	}
	if err := postgres.UpsertProblemTagBatch(ctx, conn, args); err != nil {
		return 0, err
	}
	return len(args), nil
}

func mergeProblemTagRows(
	ctx context.Context,
	conn postgres.BatchSender,
	q *postgres.Queries,
	uid pgtype.UUID,
	items []ProblemTagDTO,
) (int, error) {
	if len(items) == 0 {
		return 0, nil
	}
	rows, err := q.ListProblemTags(ctx, postgres.ListProblemTagsParams{
		ProfileID: uid,
		Lim:       maxProblemTagItems,
	})
	if err != nil {
		return 0, err
	}
	existing := make(map[string][]string, len(rows))
	for _, row := range rows {
		existing[row.ItemID] = row.Tags
	}
	merged := make([]ProblemTagDTO, 0, len(items))
	for _, item := range items {
		current, found := existing[item.ItemID]
		if !found && len(existing) >= maxProblemTagItems {
			continue
		}
		seen := make(map[string]struct{}, len(current)+len(item.Tags))
		tags := make([]string, 0, maxTagsPerItem)
		for _, tag := range append(append([]string{}, current...), item.Tags...) {
			if _, ok := seen[tag]; ok {
				continue
			}
			seen[tag] = struct{}{}
			tags = append(tags, tag)
			if len(tags) == maxTagsPerItem {
				break
			}
		}
		existing[item.ItemID] = tags
		merged = append(merged, ProblemTagDTO{ItemID: item.ItemID, Tags: tags})
	}
	args := make([]postgres.UpsertProblemTagParams, 0, len(merged))
	for _, item := range merged {
		args = append(args, postgres.UpsertProblemTagParams{
			ProfileID: uid,
			ItemID:    item.ItemID,
			Tags:      item.Tags,
		})
	}
	if err := postgres.UpsertProblemTagBatch(ctx, conn, args); err != nil {
		return 0, err
	}
	return len(args), nil
}

func upsertEnrollmentRows(
	ctx context.Context,
	conn postgres.BatchSender,
	uid pgtype.UUID,
	items []EnrollmentDTO,
) ([]EnrollmentDTO, error) {
	args := make([]postgres.UpsertEnrollmentParams, len(items))
	order := make([]int, len(items))
	for i := range order {
		order[i] = i
	}
	// Concurrent batches take enrollment locks in the same order.
	slices.SortStableFunc(order, func(i, j int) int { return cmp.Compare(items[i].CourseID, items[j].CourseID) })
	for i, original := range order {
		e := items[original]
		args[i] = postgres.UpsertEnrollmentParams{
			ProfileID:        uid,
			CourseID:         e.CourseID,
			LastItemID:       pgTextPtr(e.LastItemID),
			Progress:         float32(clamp01(e.Progress)),
			CompletedAt:      pgTimePtr(e.CompletedAt),
			PointerUpdatedAt: pgtype.Timestamptz{Time: e.UpdatedAt, Valid: !e.UpdatedAt.IsZero()},
		}
	}
	rows, err := postgres.UpsertEnrollmentBatch(ctx, conn, args)
	if err != nil {
		return nil, err
	}
	out := make([]EnrollmentDTO, len(rows))
	for i, row := range rows {
		out[order[i]] = enrollmentFromUpsert(row)
	}
	return out, nil
}

func upsertReadRows(
	ctx context.Context,
	conn postgres.BatchSender,
	uid pgtype.UUID,
	items []LessonReadDTO,
) ([]LessonReadDTO, error) {
	args := make([]postgres.UpsertLessonReadParams, 0, len(items))
	for _, it := range items {
		if it.ItemID == "" {
			continue
		}
		readAt := it.ReadAt
		if readAt.IsZero() {
			readAt = time.Now().UTC()
		}
		args = append(args, postgres.UpsertLessonReadParams{
			ProfileID: uid,
			ItemID:    it.ItemID,
			ReadAt:    pgTime(readAt),
		})
	}
	rows, err := postgres.UpsertLessonReadBatch(ctx, conn, args)
	if err != nil {
		return nil, err
	}
	out := make([]LessonReadDTO, len(rows))
	for i, row := range rows {
		out[i] = lessonReadFromUpsert(row)
	}
	return out, nil
}

func upsertAssessmentRows(
	ctx context.Context,
	conn postgres.BatchSender,
	uid pgtype.UUID,
	items []AssessmentResultDTO,
) ([]AssessmentResultDTO, error) {
	args := make([]postgres.UpsertAssessmentResultParams, 0, len(items))
	for _, it := range items {
		if it.CheckpointID == "" {
			continue
		}
		args = append(args, postgres.UpsertAssessmentResultParams{
			ProfileID:    uid,
			CheckpointID: it.CheckpointID,
			BestPct:      int32(clampPct(it.BestPct)),
			Attempts:     int32(max(0, it.Attempts)),
			PassedAt:     pgTimePtr(it.PassedAt),
			// nil encodes as SQL NULL, which the upsert reads as "preserve the
			// stored set" so sync pushes cannot clobber grading state.
			CorrectQuestionIds: it.CorrectQuestionIds,
		})
	}
	rows, err := postgres.UpsertAssessmentResultBatch(ctx, conn, args)
	if err != nil {
		return nil, err
	}
	out := make([]AssessmentResultDTO, len(rows))
	for i, row := range rows {
		out[i] = assessmentFromUpsert(row)
	}
	return out, nil
}

func upsertActivityRows(
	ctx context.Context,
	conn postgres.BatchSender,
	uid pgtype.UUID,
	ownerID string,
	items []ActivityDayDTO,
) ([]ActivityDayDTO, error) {
	args := make([]postgres.UpsertActivityDayParams, 0, len(items))
	for _, it := range items {
		if !validActivityDay(it.Date) || it.Count <= 0 {
			continue
		}
		// Clamp before narrowing: the column is int4 and Count arrives from a
		// request body, so an unclamped int→int32 conversion wraps — a count of
		// 3e9 lands as a negative day total and poisons every streak and heatmap
		// sum derived from it. Shared by the PUT and guest-import paths.
		count := it.Count
		if count > maxActivityDayCount {
			count = maxActivityDayCount
		}
		args = append(args, postgres.UpsertActivityDayParams{
			ID:        activityDayUUID(ownerID, it.Date),
			ProfileID: uid,
			Day:       it.Date,
			Count:     int32(count),
		})
	}
	rows, err := postgres.UpsertActivityDayBatch(ctx, conn, args)
	if err != nil {
		return nil, err
	}
	out := make([]ActivityDayDTO, len(rows))
	for i, row := range rows {
		out[i] = activityFromUpsert(row)
	}
	return out, nil
}

func upsertTypeAlongRows(
	ctx context.Context,
	conn postgres.BatchSender,
	uid pgtype.UUID,
	items []TypeAlongProgressDTO,
) ([]TypeAlongProgressDTO, error) {
	batch := &pgx.Batch{}
	queued := 0
	for _, item := range items {
		itemID := canonicalizeTypeAlongItemID(item.ItemID)
		if itemID == "" {
			continue
		}
		batch.Queue(typeAlongUpsertSQL, uid, itemID, clampTypeAlongProgress(item.BestProgress))
		queued++
	}
	if queued == 0 {
		return nil, nil
	}
	return readTypeAlongUpsertBatch(conn.SendBatch(ctx, batch), queued)
}
