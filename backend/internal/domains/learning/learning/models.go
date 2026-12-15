package learning

import (
	"encoding/json"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/jackc/pgx/v5/pgtype"
)

// ProblemProgressDTO is the server mirror of the client ProblemStat.
type ProblemProgressDTO struct {
	ProblemID     string     `json:"problemId"`
	Attempts      int        `json:"attempts"`
	Correct       int        `json:"correct"`
	Streak        int        `json:"streak"`
	BestStreak    int        `json:"bestStreak"`
	Mastered      bool       `json:"mastered"`
	LastAttemptAt *time.Time `json:"lastAttemptAt,omitempty"`
	UpdatedAt     time.Time  `json:"updatedAt"`
	// Canonical-run evidence and mastered are server-owned. Only the judged
	// verify-run-v2 challenge-consume path may latch them; client sync strips
	// both.
	RunPassed        bool            `json:"runPassed"`
	RunPassedVersion string          `json:"runPassedVersion,omitempty"`
	RunPassedAt      *time.Time      `json:"runPassedAt,omitempty"`
	DojoLevels       json.RawMessage `json:"dojoLevels,omitempty"`
}

// stripClientProgressTrust clears fields a sync/import push must not latch:
// canonical-run evidence (credentials) and mastered (solve/topic badges).
// Trusted writers — runner-attested run verification and memory-house
// attempts — set those columns through dedicated SQL paths that never call
// this helper.
// Counter soft-latching (stored+1) is applied separately via
// softLatchProgressCounters after ListProgress.
func stripClientProgressTrust(items []ProblemProgressDTO) []ProblemProgressDTO {
	for i := range items {
		items[i].RunPassed = false
		items[i].RunPassedVersion = ""
		items[i].RunPassedAt = nil
		items[i].Mastered = false
	}
	return items
}

// progressCounterIndex maps problemId → stored counters for sync soft-latch.
func progressCounterIndex(items []ProblemProgressDTO) map[string]ProblemProgressDTO {
	out := make(map[string]ProblemProgressDTO, len(items))
	for _, item := range items {
		if item.ProblemID == "" {
			continue
		}
		out[item.ProblemID] = item
	}
	return out
}

// softLatchProgressCounters caps attempts/correct/streak/bestStreak to stored+1
// per sync (or 1 for a new problem), matching review-rep soft-latch. Larger
// jumps belong on attested attempt paths.
func softLatchProgressCounters(
	items []ProblemProgressDTO, stored map[string]ProblemProgressDTO,
) []ProblemProgressDTO {
	for i := range items {
		prev, ok := stored[items[i].ProblemID]
		maxAttempts, maxCorrect, maxStreak, maxBest := 1, 1, 1, 1
		if isDojoProgressID(items[i].ProblemID) {
			maxCorrect = 3
			maxBest = 3
		}
		if ok {
			maxAttempts = prev.Attempts + 1
			maxCorrect = prev.Correct + 1
			maxStreak = prev.Streak + 1
			maxBest = prev.BestStreak + 1
			if isDojoProgressID(items[i].ProblemID) {
				maxCorrect = prev.Correct + 3
				maxBest = prev.BestStreak + 3
			}
		}
		if items[i].Attempts > maxAttempts {
			items[i].Attempts = maxAttempts
		}
		if items[i].Correct > maxCorrect {
			items[i].Correct = maxCorrect
		}
		if items[i].Streak > maxStreak {
			items[i].Streak = maxStreak
		}
		if items[i].BestStreak > maxBest {
			items[i].BestStreak = maxBest
		}
		if ceiling := progressCorrectCeiling(items[i].ProblemID, items[i].Attempts); items[i].Correct > ceiling {
			items[i].Correct = ceiling
		}
	}
	return items
}

// ReviewCardDTO is one FSRS scheduling record. `Fsrs` is the opaque ts-fsrs Card blob.
type ReviewCardDTO struct {
	ProblemID    string          `json:"problemId"`
	Due          time.Time       `json:"due"`
	IntervalDays int             `json:"intervalDays"`
	Reps         int             `json:"reps"`
	Fsrs         json.RawMessage `json:"fsrs"`
	UpdatedAt    time.Time       `json:"updatedAt"`
}

// AttemptDTO is one row of the append-only attempt log. `ID` is client-generated.
type AttemptDTO struct {
	ID         string          `json:"id"`
	ProblemID  string          `json:"problemId"`
	Kind       string          `json:"kind"`
	Correct    bool            `json:"correct"`
	DurationMs *int            `json:"durationMs,omitempty"`
	Detail     json.RawMessage `json:"detail,omitempty"`
	CreatedAt  time.Time       `json:"createdAt"`
}

// NoteDTO is a per-item note (kind 'note' or 'edge_cases').
type NoteDTO struct {
	ItemID    string    `json:"itemId"`
	Kind      string    `json:"kind"`
	Body      string    `json:"body"`
	UpdatedAt time.Time `json:"updatedAt"`
	// ArchivedAt is read-only on this DTO: it is set by the per-note archive
	// route and never written by the PUT upsert. Absent on a working note and on
	// upsert acks, which do not read it back.
	ArchivedAt *time.Time `json:"archivedAt,omitempty"`
}

// CodeDraftDTO is one student code draft, keyed per (item, language).
type CodeDraftDTO struct {
	ItemID    string    `json:"itemId"`
	Language  string    `json:"language"`
	Code      string    `json:"code"`
	UpdatedAt time.Time `json:"updatedAt"`
}

// ProblemTagDTO is one learner-owned tag list for a catalog item.
type ProblemTagDTO struct {
	ItemID string   `json:"itemId"`
	Tags   []string `json:"tags"`
}

// EnrollmentDTO is a course enrollment with resume position + completion.
type EnrollmentDTO struct {
	CourseID    string     `json:"courseId"`
	EnrolledAt  time.Time  `json:"enrolledAt"`
	LastItemID  string     `json:"lastItemId,omitempty"`
	Progress    float64    `json:"progress"`
	CompletedAt *time.Time `json:"completedAt,omitempty"`
	UpdatedAt   time.Time  `json:"updatedAt"`
}

// stripEnrollmentCompletion clears client-supplied course completion and
// progress. SQL latches completed_at via coalesce and progress via greatest(),
// and RewardEvidence / CompleteCourseIfEligible derive both server-side — so a
// sync push of completedAt or progress:1 must not unlock badges or resume %.
func stripEnrollmentCompletion(items []EnrollmentDTO) []EnrollmentDTO {
	for i := range items {
		items[i].CompletedAt = nil
		items[i].Progress = 0
	}
	return items
}

// LessonReadDTO is one lesson marked read (mirrors client readings map).
type LessonReadDTO struct {
	ItemID string    `json:"itemId"`
	ReadAt time.Time `json:"readAt"`
}

// stampLessonReadTimes replaces client-chosen readAt clocks with the server's
// UTC now. SQL keeps the earliest via least(), so re-sync cannot bump an old
// read into "today"; new rows get a clock the client cannot forge.
func stampLessonReadTimes(items []LessonReadDTO, now time.Time) []LessonReadDTO {
	if now.IsZero() {
		now = time.Now().UTC()
	} else {
		now = now.UTC()
	}
	for i := range items {
		items[i].ReadAt = now
	}
	return items
}

// AssessmentResultDTO is one checkpoint score (mirrors client AssessmentRecord).
type AssessmentResultDTO struct {
	CheckpointID string     `json:"checkpointId"`
	BestPct      int        `json:"bestPct"`
	Attempts     int        `json:"attempts"`
	PassedAt     *time.Time `json:"passedAt,omitempty"`
	UpdatedAt    time.Time  `json:"updatedAt"`
	// CorrectQuestionIds is server-owned grading state, written only by
	// handleGradeCheckpoint. A nil value on the way in means "preserve what is
	// stored", so client-supplied values are stripped before any upsert; see
	// stripServerGradingState.
	CorrectQuestionIds []string `json:"correctQuestionIds,omitempty"`
}

// stripServerGradingState clears the fields the server owns from a
// client-supplied batch: the grading set, the score, the pass timestamp and the
// attempt count. BestPct, Attempts and PassedAt latch in SQL (greatest() /
// earliest non-null), so a sync or import push carrying bestPct:100 would
// permanently mark the checkpoint passed without a single answer ever being
// graded, and one carrying attempts:0 would hide how many tries it took. Attempts
// is server-derived: handleGradeCheckpoint increments it by exactly one per
// graded attempt. Zero/nil are the neutral values for that merge, so stripping
// preserves whatever the grader stored.
func stripServerGradingState(items []AssessmentResultDTO) []AssessmentResultDTO {
	for i := range items {
		items[i].BestPct = 0
		items[i].Attempts = 0
		items[i].PassedAt = nil
		items[i].CorrectQuestionIds = nil
	}
	return items
}

// assessmentGradingNeutral reports whether every grading field is the SQL-merge
// neutral value. After stripServerGradingState every row is neutral; skipping
// those upserts prevents guest-import / sync from minting empty assessment rows.
func assessmentGradingNeutral(a AssessmentResultDTO) bool {
	return a.BestPct == 0 && a.Attempts == 0 && a.PassedAt == nil && len(a.CorrectQuestionIds) == 0
}

// withoutNeutralAssessments drops rows that carry no grading state after strip.
func withoutNeutralAssessments(items []AssessmentResultDTO) []AssessmentResultDTO {
	out := make([]AssessmentResultDTO, 0, len(items))
	for _, item := range items {
		if assessmentGradingNeutral(item) {
			continue
		}
		out = append(out, item)
	}
	return out
}

// publicAssessment clears server-owned grading keys before a response leaves
// the process. Clients must not see which question ids were credited.
func publicAssessment(a AssessmentResultDTO) AssessmentResultDTO {
	a.CorrectQuestionIds = nil
	return a
}

func publicAssessments(items []AssessmentResultDTO) []AssessmentResultDTO {
	out := make([]AssessmentResultDTO, 0, len(items))
	for _, a := range items {
		if !isRecallDojoAssessment(a.CheckpointID) {
			out = append(out, publicAssessment(a))
		}
	}
	return out
}

// ActivityDayDTO is one calendar-day study count (mirrors client activity.days).
type ActivityDayDTO struct {
	Date  string `json:"date"`
	Count int    `json:"count"`
}

/* -------------------------------------------------------- pgtype conversions */

func pgTime(t time.Time) pgtype.Timestamptz {
	return pgtype.Timestamptz{Time: t, Valid: !t.IsZero()}
}

func pgTimePtr(t *time.Time) pgtype.Timestamptz {
	if t == nil || t.IsZero() {
		return pgtype.Timestamptz{}
	}
	return pgtype.Timestamptz{Time: *t, Valid: true}
}

func timePtr(t pgtype.Timestamptz) *time.Time {
	if !t.Valid {
		return nil
	}
	tt := t.Time.UTC()
	return &tt
}

// utc renders a stored timestamp in UTC so the client always receives `...Z` ISO
// strings, matching the FSRS Card serialization it round-trips.
func utc(t pgtype.Timestamptz) time.Time {
	return t.Time.UTC()
}

func pgInt4Ptr(v *int) pgtype.Int4 {
	if v == nil {
		return pgtype.Int4{}
	}
	return pgtype.Int4{Int32: int32(*v), Valid: true}
}

func intPtr(v pgtype.Int4) *int {
	if !v.Valid {
		return nil
	}
	n := int(v.Int32)
	return &n
}

func pgTextPtr(s string) pgtype.Text {
	if s == "" {
		return pgtype.Text{}
	}
	return pgtype.Text{String: s, Valid: true}
}

// jsonbIn defaults empty/omitted JSON to an empty object so the not-null jsonb
// columns always receive valid input, and drops the \u0000 and lone surrogates
// jsonb refuses from client text.
func jsonbIn(raw json.RawMessage) []byte {
	if len(raw) == 0 {
		return []byte("{}")
	}
	if safe, err := database.JSONBSafe(raw); err == nil {
		return safe
	}
	return raw
}

func jsonbOut(b []byte) json.RawMessage {
	if len(b) == 0 {
		return json.RawMessage("{}")
	}
	return json.RawMessage(b)
}

/* -------------------------------------------------------- row -> DTO mappers */

func progressFromRow(r postgres.ListProblemProgressRow) ProblemProgressDTO {
	return ProblemProgressDTO{
		ProblemID:        r.ProblemID,
		Attempts:         int(r.Attempts),
		Correct:          int(r.Correct),
		Streak:           int(r.Streak),
		BestStreak:       int(r.BestStreak),
		Mastered:         r.Mastered,
		RunPassed:        r.RunPassed,
		RunPassedVersion: r.RunPassedVersion.String,
		RunPassedAt:      timePtr(r.RunPassedAt),
		LastAttemptAt:    timePtr(r.LastAttemptAt),
		UpdatedAt:        utc(r.UpdatedAt),
		DojoLevels:       dojoLevelsFromColumn(r.DojoLevels),
	}
}

func progressFromPageRow(r postgres.ListProblemProgressPageRow) ProblemProgressDTO {
	return ProblemProgressDTO{
		ProblemID:        r.ProblemID,
		Attempts:         int(r.Attempts),
		Correct:          int(r.Correct),
		Streak:           int(r.Streak),
		BestStreak:       int(r.BestStreak),
		Mastered:         r.Mastered,
		RunPassed:        r.RunPassed,
		RunPassedVersion: r.RunPassedVersion.String,
		RunPassedAt:      timePtr(r.RunPassedAt),
		LastAttemptAt:    timePtr(r.LastAttemptAt),
		UpdatedAt:        utc(r.UpdatedAt),
		DojoLevels:       dojoLevelsFromColumn(r.DojoLevels),
	}
}

func progressFromUpsert(r postgres.UpsertProblemProgressRow) ProblemProgressDTO {
	return ProblemProgressDTO{
		ProblemID:        r.ProblemID,
		Attempts:         int(r.Attempts),
		Correct:          int(r.Correct),
		Streak:           int(r.Streak),
		BestStreak:       int(r.BestStreak),
		Mastered:         r.Mastered,
		RunPassed:        r.RunPassed,
		RunPassedVersion: r.RunPassedVersion.String,
		RunPassedAt:      timePtr(r.RunPassedAt),
		LastAttemptAt:    timePtr(r.LastAttemptAt),
		UpdatedAt:        utc(r.UpdatedAt),
		DojoLevels:       dojoLevelsFromColumn(r.DojoLevels),
	}
}

func reviewFromRow(r postgres.ListReviewScheduleRow) ReviewCardDTO {
	return ReviewCardDTO{
		ProblemID:    r.ProblemID,
		Due:          utc(r.Due),
		IntervalDays: int(r.IntervalDays),
		Reps:         int(r.Reps),
		Fsrs:         jsonbOut(r.Fsrs),
		UpdatedAt:    utc(r.UpdatedAt),
	}
}

func reviewFromPageRow(r postgres.ListReviewSchedulePageRow) ReviewCardDTO {
	return ReviewCardDTO{
		ProblemID:    r.ProblemID,
		Due:          utc(r.Due),
		IntervalDays: int(r.IntervalDays),
		Reps:         int(r.Reps),
		Fsrs:         jsonbOut(r.Fsrs),
		UpdatedAt:    utc(r.UpdatedAt),
	}
}

func reviewFromDue(r postgres.ListDueReviewsRow) ReviewCardDTO {
	return ReviewCardDTO{
		ProblemID:    r.ProblemID,
		Due:          utc(r.Due),
		IntervalDays: int(r.IntervalDays),
		Reps:         int(r.Reps),
		Fsrs:         jsonbOut(r.Fsrs),
		UpdatedAt:    utc(r.UpdatedAt),
	}
}

func reviewFromUpsert(r postgres.UpsertReviewCardRow) ReviewCardDTO {
	return ReviewCardDTO{
		ProblemID:    r.ProblemID,
		Due:          utc(r.Due),
		IntervalDays: int(r.IntervalDays),
		Reps:         int(r.Reps),
		Fsrs:         jsonbOut(r.Fsrs),
		UpdatedAt:    utc(r.UpdatedAt),
	}
}

func mistakeFromRow(r postgres.ListRecentMistakesRow) AttemptDTO {
	return AttemptDTO{
		ID:         r.ID,
		ProblemID:  r.ProblemID,
		Kind:       r.Kind,
		Correct:    r.Correct,
		DurationMs: intPtr(r.DurationMs),
		Detail:     jsonbOut(r.Detail),
		CreatedAt:  utc(r.CreatedAt),
	}
}

func mistakeFromPageRow(r postgres.ListRecentMistakesPageRow) AttemptDTO {
	return AttemptDTO{
		ID:         r.ID,
		ProblemID:  r.ProblemID,
		Kind:       r.Kind,
		Correct:    r.Correct,
		DurationMs: intPtr(r.DurationMs),
		Detail:     jsonbOut(r.Detail),
		CreatedAt:  utc(r.CreatedAt),
	}
}

func noteFromRow(r postgres.ListNotesRow) NoteDTO {
	return NoteDTO{ItemID: r.ItemID, Kind: r.Kind, Body: r.Body, UpdatedAt: utc(r.UpdatedAt), ArchivedAt: noteArchivedAt(r.ArchivedAt)}
}

// noteArchivedAt is nil for a note in the working library list.
func noteArchivedAt(t pgtype.Timestamptz) *time.Time {
	if !t.Valid {
		return nil
	}
	at := t.Time.UTC()
	return &at
}

func noteFromUpsert(r postgres.UpsertNoteRow) NoteDTO {
	return NoteDTO{ItemID: r.ItemID, Kind: r.Kind, Body: r.Body, UpdatedAt: utc(r.UpdatedAt)}
}

func draftFromRow(r postgres.ListCodeDraftsRow) CodeDraftDTO {
	return CodeDraftDTO{ItemID: r.ItemID, Language: r.Language, Code: r.Code, UpdatedAt: utc(r.UpdatedAt)}
}

func draftFromUpsert(r postgres.UpsertCodeDraftRow) CodeDraftDTO {
	return CodeDraftDTO{ItemID: r.ItemID, Language: r.Language, Code: r.Code, UpdatedAt: utc(r.UpdatedAt)}
}

func enrollmentFromRow(r postgres.ListEnrollmentsRow) EnrollmentDTO {
	return EnrollmentDTO{
		CourseID:    r.CourseID,
		EnrolledAt:  utc(r.EnrolledAt),
		LastItemID:  r.LastItemID.String,
		Progress:    float64(r.Progress),
		CompletedAt: timePtr(r.CompletedAt),
		UpdatedAt:   utc(r.UpdatedAt),
	}
}

func enrollmentFromUpsert(r postgres.UpsertEnrollmentRow) EnrollmentDTO {
	return EnrollmentDTO{
		CourseID:    r.CourseID,
		EnrolledAt:  utc(r.EnrolledAt),
		LastItemID:  r.LastItemID.String,
		Progress:    float64(r.Progress),
		CompletedAt: timePtr(r.CompletedAt),
		UpdatedAt:   utc(r.UpdatedAt),
	}
}

func lessonReadFromRow(r postgres.ListLessonReadsRow) LessonReadDTO {
	return LessonReadDTO{ItemID: r.ItemID, ReadAt: utc(r.ReadAt)}
}

func lessonReadFromUpsert(r postgres.UpsertLessonReadRow) LessonReadDTO {
	return LessonReadDTO{ItemID: r.ItemID, ReadAt: utc(r.ReadAt)}
}

func assessmentFromRow(r postgres.ListAssessmentResultsRow) AssessmentResultDTO {
	return AssessmentResultDTO{
		CheckpointID:       r.CheckpointID,
		BestPct:            int(r.BestPct),
		Attempts:           int(r.Attempts),
		PassedAt:           timePtr(r.PassedAt),
		UpdatedAt:          utc(r.UpdatedAt),
		CorrectQuestionIds: r.CorrectQuestionIds,
	}
}

func assessmentFromUpsert(r postgres.UpsertAssessmentResultRow) AssessmentResultDTO {
	return AssessmentResultDTO{
		CheckpointID:       r.CheckpointID,
		BestPct:            int(r.BestPct),
		Attempts:           int(r.Attempts),
		PassedAt:           timePtr(r.PassedAt),
		UpdatedAt:          utc(r.UpdatedAt),
		CorrectQuestionIds: r.CorrectQuestionIds,
	}
}

func activityFromRow(r postgres.ListActivityDaysRow) ActivityDayDTO {
	return ActivityDayDTO{Date: r.Day, Count: int(r.Count)}
}

func activityFromUpsert(r postgres.UpsertActivityDayRow) ActivityDayDTO {
	return ActivityDayDTO{Date: r.Day, Count: int(r.Count)}
}
