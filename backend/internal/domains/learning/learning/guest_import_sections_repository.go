package learning

import (
	"cmp"
	"context"
	"math"
	"slices"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/learning/learning/sqlcgen"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

/* --------------------------------------------------------------------------
   Transaction-scoped section writers. Each Upsert* repository method wraps one
   of these in its own transaction; ImportGuestSnapshot runs them all in one.
   Writes are pipelined via pgx.Batch and sorted by key so concurrent writers
   acquire row locks in a consistent order (avoiding 40P01 deadlocks).
   -------------------------------------------------------------------------- */

func clampNonNegInt32(n int) int32 {
	if n <= 0 {
		return 0
	}
	if n > math.MaxInt32 {
		return math.MaxInt32
	}
	return int32(n)
}

func upsertProgressRows(
	ctx context.Context,
	conn sqlcgen.BatchSender,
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
	args := make([]sqlcgen.UpsertProblemProgressParams, 0, len(items))
	for _, i := range order {
		it := items[i]
		args = append(args, sqlcgen.UpsertProblemProgressParams{
			ProfileID:        uid,
			ProblemID:        it.ProblemID,
			Attempts:         clampNonNegInt32(it.Attempts),
			Correct:          clampNonNegInt32(it.Correct),
			Streak:           clampNonNegInt32(it.Streak),
			BestStreak:       clampNonNegInt32(it.BestStreak),
			Mastered:         it.Mastered,
			RunPassed:        it.RunPassed,
			RunPassedVersion: it.RunPassedVersion,
			RunPassedAt:      pgTimePtr(it.RunPassedAt),
			LastAttemptAt:    pgTimePtr(it.LastAttemptAt),
			DojoLevels:       normalizeDojoLevels(it.ProblemID, it.DojoLevels),
		})
	}
	rows, err := sqlcgen.UpsertProblemProgressBatch(ctx, conn, args)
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
	conn sqlcgen.BatchSender,
	uid pgtype.UUID,
	cards []ReviewCardDTO,
) ([]ReviewCardDTO, error) {
	order := make([]int, len(cards))
	for i := range order {
		order[i] = i
	}
	slices.SortStableFunc(order, func(a, b int) int {
		return cmp.Compare(cards[a].ProblemID, cards[b].ProblemID)
	})
	args := make([]sqlcgen.UpsertReviewCardParams, 0, len(cards))
	for _, i := range order {
		c := cards[i]
		args = append(args, sqlcgen.UpsertReviewCardParams{
			ProfileID:    uid,
			ProblemID:    c.ProblemID,
			Due:          pgTime(c.Due),
			IntervalDays: clampNonNegInt32(c.IntervalDays),
			Reps:         clampNonNegInt32(c.Reps),
			Fsrs:         jsonbIn(c.Fsrs),
		})
	}
	rows, err := sqlcgen.UpsertReviewCardBatch(ctx, conn, args)
	if err != nil {
		return nil, err
	}
	out := make([]ReviewCardDTO, len(rows))
	for k, row := range rows {
		out[order[k]] = reviewFromUpsert(row)
	}
	return out, nil
}

func upsertNoteRows(
	ctx context.Context,
	conn sqlcgen.BatchSender,
	uid pgtype.UUID,
	notes []NoteDTO,
) ([]NoteDTO, error) {
	order := make([]int, len(notes))
	kinds := make([]string, len(notes))
	for i, n := range notes {
		order[i] = i
		kinds[i] = normalizeNoteKind(n.Kind)
	}
	slices.SortStableFunc(order, func(a, b int) int {
		if c := cmp.Compare(notes[a].ItemID, notes[b].ItemID); c != 0 {
			return c
		}
		return cmp.Compare(kinds[a], kinds[b])
	})
	now := time.Now()
	args := make([]sqlcgen.UpsertNoteParams, 0, len(notes))
	for _, i := range order {
		n := notes[i]
		updated := n.UpdatedAt
		if updated.IsZero() {
			updated = now
		}
		args = append(args, sqlcgen.UpsertNoteParams{
			ProfileID: uid,
			ItemID:    n.ItemID,
			Kind:      kinds[i],
			Body:      n.Body,
			UpdatedAt: pgTime(updated),
		})
	}
	rows, err := sqlcgen.UpsertNoteBatch(ctx, conn, args)
	if err != nil {
		return nil, err
	}
	out := make([]NoteDTO, len(rows))
	for k, row := range rows {
		out[order[k]] = noteFromUpsert(row)
	}
	return out, nil
}

// mergeBookmarkRows unions itemIDs into the owner's existing bookmarks. Import
// carries one guest device's partial list, so replacing the account's set with
// it wiped bookmarks saved from every other device.
func mergeBookmarkRows(
	ctx context.Context,
	q *sqlcgen.Queries,
	uid pgtype.UUID,
	itemIDs []string,
) (int, error) {
	existingRows, err := q.ListBookmarks(ctx, sqlcgen.ListBookmarksParams{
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
		slices.Sort(unique)
		if err := q.InsertBookmarks(ctx, sqlcgen.InsertBookmarksParams{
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
	conn sqlcgen.BatchSender,
	q *sqlcgen.Queries,
	uid pgtype.UUID,
	items []ProblemTagDTO,
) (int, error) {
	if err := q.DeleteProblemTagsForOwner(ctx, uid); err != nil {
		return 0, err
	}
	args := make([]sqlcgen.UpsertProblemTagParams, 0, len(items))
	for _, item := range items {
		args = append(args, sqlcgen.UpsertProblemTagParams{
			ProfileID: uid,
			ItemID:    item.ItemID,
			Tags:      item.Tags,
		})
	}
	slices.SortStableFunc(args, func(a, b sqlcgen.UpsertProblemTagParams) int {
		return cmp.Compare(a.ItemID, b.ItemID)
	})
	if err := sqlcgen.UpsertProblemTagBatch(ctx, conn, args); err != nil {
		return 0, err
	}
	return len(args), nil
}

func mergeProblemTagRows(
	ctx context.Context,
	conn sqlcgen.BatchSender,
	q *sqlcgen.Queries,
	uid pgtype.UUID,
	items []ProblemTagDTO,
) (int, error) {
	if len(items) == 0 {
		return 0, nil
	}
	rows, err := q.ListProblemTags(ctx, sqlcgen.ListProblemTagsParams{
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
	slices.SortStableFunc(merged, func(a, b ProblemTagDTO) int {
		return cmp.Compare(a.ItemID, b.ItemID)
	})
	args := make([]sqlcgen.UpsertProblemTagParams, 0, len(merged))
	for _, item := range merged {
		args = append(args, sqlcgen.UpsertProblemTagParams{
			ProfileID: uid,
			ItemID:    item.ItemID,
			Tags:      item.Tags,
		})
	}
	if err := sqlcgen.UpsertProblemTagBatch(ctx, conn, args); err != nil {
		return 0, err
	}
	return len(args), nil
}

func upsertEnrollmentRows(
	ctx context.Context,
	conn sqlcgen.BatchSender,
	uid pgtype.UUID,
	items []EnrollmentDTO,
) ([]EnrollmentDTO, error) {
	args := make([]sqlcgen.UpsertEnrollmentParams, len(items))
	order := make([]int, len(items))
	for i := range order {
		order[i] = i
	}
	// Concurrent batches take enrollment locks in the same order.
	slices.SortStableFunc(order, func(i, j int) int { return cmp.Compare(items[i].CourseID, items[j].CourseID) })
	for i, original := range order {
		e := items[original]
		args[i] = sqlcgen.UpsertEnrollmentParams{
			ProfileID:        uid,
			CourseID:         e.CourseID,
			LastItemID:       pgTextPtr(e.LastItemID),
			Progress:         float32(clamp01(e.Progress)),
			CompletedAt:      pgTimePtr(e.CompletedAt),
			PointerUpdatedAt: pgtype.Timestamptz{Time: e.UpdatedAt, Valid: !e.UpdatedAt.IsZero()},
		}
	}
	rows, err := sqlcgen.UpsertEnrollmentBatch(ctx, conn, args)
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
	conn sqlcgen.BatchSender,
	uid pgtype.UUID,
	items []LessonReadDTO,
	meta map[string]ItemVersionCourseInfo,
) ([]LessonReadDTO, error) {
	order := make([]int, 0, len(items))
	for i, it := range items {
		if it.ItemID != "" {
			order = append(order, i)
		}
	}
	slices.SortStableFunc(order, func(a, b int) int {
		return cmp.Compare(items[a].ItemID, items[b].ItemID)
	})
	now := time.Now().UTC()
	args := make([]sqlcgen.UpsertLessonReadParams, 0, len(order))
	for _, i := range order {
		it := items[i]
		readAt := it.ReadAt
		if readAt.IsZero() {
			readAt = now
		}
		var ver pgtype.Text
		if info, ok := meta[it.ItemID]; ok {
			ver = pgtype.Text{String: info.ContentVersion, Valid: true}
		}
		args = append(args, sqlcgen.UpsertLessonReadParams{
			ProfileID:      uid,
			ItemID:         it.ItemID,
			ReadAt:         pgTime(readAt),
			ContentVersion: ver,
		})
	}
	rows, err := sqlcgen.UpsertLessonReadBatch(ctx, conn, args)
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
	conn sqlcgen.BatchSender,
	uid pgtype.UUID,
	items []AssessmentResultDTO,
) ([]AssessmentResultDTO, error) {
	order := make([]int, 0, len(items))
	for i, it := range items {
		if it.CheckpointID != "" {
			order = append(order, i)
		}
	}
	slices.SortStableFunc(order, func(a, b int) int {
		return cmp.Compare(items[a].CheckpointID, items[b].CheckpointID)
	})
	args := make([]sqlcgen.UpsertAssessmentResultParams, 0, len(order))
	for _, i := range order {
		it := items[i]
		args = append(args, sqlcgen.UpsertAssessmentResultParams{
			ProfileID:    uid,
			CheckpointID: it.CheckpointID,
			BestPct:      int32(clampPct(it.BestPct)),
			Attempts:     clampNonNegInt32(it.Attempts),
			PassedAt:     pgTimePtr(it.PassedAt),
			// nil encodes as SQL NULL, which the upsert reads as "preserve the
			// stored set" so sync pushes cannot clobber grading state.
			CorrectQuestionIds: it.CorrectQuestionIds,
		})
	}
	rows, err := sqlcgen.UpsertAssessmentResultBatch(ctx, conn, args)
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
	conn sqlcgen.BatchSender,
	uid pgtype.UUID,
	ownerID string,
	items []ActivityDayDTO,
) ([]ActivityDayDTO, error) {
	order := make([]int, 0, len(items))
	for i, it := range items {
		if validActivityDay(it.Date) && it.Count > 0 {
			order = append(order, i)
		}
	}
	slices.SortStableFunc(order, func(a, b int) int {
		return cmp.Compare(items[a].Date, items[b].Date)
	})
	args := make([]sqlcgen.UpsertActivityDayParams, 0, len(order))
	for _, i := range order {
		it := items[i]
		// Clamp before narrowing: the column is int4 and Count arrives from a
		// request body, so an unclamped int→int32 conversion wraps — a count of
		// 3e9 lands as a negative day total and poisons every streak and heatmap
		// sum derived from it. Shared by the PUT and guest-import paths.
		count := min(it.Count, maxActivityDayCount)
		args = append(args, sqlcgen.UpsertActivityDayParams{
			ID:        activityDayUUID(ownerID, it.Date),
			ProfileID: uid,
			Day:       it.Date,
			Count:     int32(count),
		})
	}
	rows, err := sqlcgen.UpsertActivityDayBatch(ctx, conn, args)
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
	conn sqlcgen.BatchSender,
	uid pgtype.UUID,
	items []TypeAlongProgressDTO,
) ([]TypeAlongProgressDTO, error) {
	type entry struct {
		itemID   string
		progress float64
	}
	entries := make([]entry, 0, len(items))
	for _, item := range items {
		itemID := canonicalizeTypeAlongItemID(item.ItemID)
		if itemID == "" {
			continue
		}
		entries = append(entries, entry{itemID: itemID, progress: clampTypeAlongProgress(item.BestProgress)})
	}
	if len(entries) == 0 {
		return nil, nil
	}
	slices.SortStableFunc(entries, func(a, b entry) int {
		return cmp.Compare(a.itemID, b.itemID)
	})
	batch := &pgx.Batch{}
	for _, e := range entries {
		batch.Queue(typeAlongUpsertSQL, uid, e.itemID, e.progress)
	}
	return readTypeAlongUpsertBatch(conn.SendBatch(ctx, batch), len(entries))
}
