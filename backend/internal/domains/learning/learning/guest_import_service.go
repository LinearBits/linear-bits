package learning

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/itemalias"
)

const guestImportBadRequest = 400

func guestImportBodyHash(body guestImportBody) string {
	raw, err := json.Marshal(body)
	if err != nil {
		return ""
	}
	sum := sha256.Sum256(raw)
	return hex.EncodeToString(sum[:])
}

// prepareImportedReviews validates guest review counters before any write.
func prepareImportedReviews(cards []ReviewCardDTO) error {
	for _, card := range cards {
		if err := validateReviewCounters(card.Reps, card.IntervalDays); err != nil {
			return err
		}
	}
	return nil
}

type guestImportBody struct {
	Progress          []ProblemProgressDTO             `json:"progress"`
	Reviews           []ReviewCardDTO                  `json:"reviews"`
	Notes             []NoteDTO                        `json:"notes"`
	Bookmarks         []string                         `json:"bookmarks"`
	ProblemTags       []ProblemTagDTO                  `json:"problemTags"`
	Enrollments       []EnrollmentDTO                  `json:"enrollments"`
	Reads             []LessonReadDTO                  `json:"reads"`
	Assessments       []AssessmentResultDTO            `json:"assessments"`
	Activity          []ActivityDayDTO                 `json:"activity"`
	MemoryLanguage    *MemoryLanguageProgressImportDTO `json:"memoryLanguage"`
	TypeAlong         []TypeAlongProgressDTO           `json:"typeAlong"`
	MemoryCards       []ProblemMemoryCardDTO           `json:"memoryCards"`
	MemoryRoomChoices []MemoryRoomChoiceDTO            `json:"memoryRoomChoices"`
}

func (b *guestImportBody) validate() (int, string) {
	now := time.Now().UTC()
	for _, limit := range []struct {
		name string
		n    int
		max  int
	}{
		{"progress", len(b.Progress), maxProgressPush},
		{"reviews", len(b.Reviews), maxReviewsPush},
		{"notes", len(b.Notes), maxNotesPush},
		{"bookmarks", len(b.Bookmarks), maxBookmarks},
		{"problemTags", len(b.ProblemTags), maxProblemTagItems},
		{"enrollments", len(b.Enrollments), maxEnrollments},
		{"reads", len(b.Reads), maxReadsPush},
		{"assessments", len(b.Assessments), maxAssessmentsPush},
		{"activity", len(b.Activity), maxActivityDays},
		{"typeAlong", len(b.TypeAlong), maxTypeAlongPush},
		{"memoryCards", len(b.MemoryCards), maxProblemMemoryCardsPush},
		{"memoryRoomChoices", len(b.MemoryRoomChoices), maxMemoryRoomChoicesPush},
	} {
		if limit.n > limit.max {
			return guestImportBadRequest, limit.name + " too large"
		}
	}
	normalizeID := func(raw, field string, optional bool) (string, string) {
		id := strings.TrimSpace(raw)
		if optional && id == "" {
			return "", ""
		}
		if id == "" || len(id) > maxLearningID || strings.ContainsRune(id, 0) {
			return "", "invalid " + field
		}
		return id, ""
	}
	normalizeItemID := func(raw, field string, optional bool) (string, string) {
		id, msg := normalizeID(raw, field, optional)
		return canonicalItemID(id), msg
	}
	for i := range b.Progress {
		id, msg := normalizeItemID(b.Progress[i].ProblemID, "problemId", false)
		if msg != "" {
			return guestImportBadRequest, msg
		}
		b.Progress[i].ProblemID = id
	}
	for i := range b.Reviews {
		id, msg := normalizeItemID(b.Reviews[i].ProblemID, "problemId", false)
		if msg != "" {
			return guestImportBadRequest, msg
		}
		b.Reviews[i].ProblemID = id
		if b.Reviews[i].Due.IsZero() {
			return guestImportBadRequest, "due required"
		}
	}
	for i := range b.Notes {
		note := &b.Notes[i]
		id, msg := normalizeItemID(note.ItemID, "itemId", false)
		if msg != "" {
			return guestImportBadRequest, msg
		}
		note.ItemID = id
		note.Kind = strings.TrimSpace(note.Kind)
		if note.Kind == "" {
			note.Kind = "note"
		}
		if note.Kind != "note" && note.Kind != "edge_cases" {
			return guestImportBadRequest, "invalid note kind"
		}
		if len(note.Body) > maxNoteBody {
			return guestImportBadRequest, "note too large"
		}
		if strings.ContainsRune(note.Body, 0) {
			return guestImportBadRequest, "invalid note body"
		}
	}
	for i := range b.Bookmarks {
		id, msg := normalizeItemID(b.Bookmarks[i], "itemId", false)
		if msg != "" {
			return guestImportBadRequest, msg
		}
		b.Bookmarks[i] = id
	}
	if len(b.Bookmarks) > 0 {
		b.Bookmarks = canonicalItemIDs(b.Bookmarks)
	}
	problemTags, err := normalizeProblemTagRows(b.ProblemTags)
	if err != nil {
		return guestImportBadRequest, err.Error()
	}
	b.ProblemTags = problemTags
	for i := range b.Enrollments {
		enrollment := &b.Enrollments[i]
		id, msg := normalizeID(enrollment.CourseID, "courseId", false)
		if msg != "" {
			return guestImportBadRequest, msg
		}
		enrollment.CourseID = itemalias.CanonicalCourse(id)
		enrollment.LastItemID, msg = normalizeItemID(enrollment.LastItemID, "lastItemId", true)
		if msg != "" {
			return guestImportBadRequest, msg
		}
	}
	for i := range b.Reads {
		id, msg := normalizeItemID(b.Reads[i].ItemID, "itemId", false)
		if msg != "" {
			return guestImportBadRequest, msg
		}
		b.Reads[i].ItemID = id
	}
	for i := range b.Assessments {
		id, msg := normalizeID(b.Assessments[i].CheckpointID, "checkpointId", false)
		if msg != "" {
			return guestImportBadRequest, msg
		}
		b.Assessments[i].CheckpointID = id
	}
	if b.MemoryLanguage != nil {
		progress, err := normalizeMemoryLanguageProgress(
			b.MemoryLanguage.Version,
			b.MemoryLanguage.CompletedQuestionIDs,
		)
		if err != nil {
			return guestImportBadRequest, err.Error()
		}
		b.MemoryLanguage = &MemoryLanguageProgressImportDTO{
			Version: progress.Version, CompletedQuestionIDs: progress.CompletedQuestionIDs,
		}
	}
	filteredTypeAlong := make([]TypeAlongProgressDTO, 0, len(b.TypeAlong))
	for i := range b.TypeAlong {
		itemID := canonicalizeTypeAlongItemID(b.TypeAlong[i].ItemID)
		if itemID == "" || len(itemID) > maxLearningID || strings.ContainsRune(itemID, 0) {
			continue
		}
		b.TypeAlong[i].ItemID = itemID
		b.TypeAlong[i].BestProgress = clampTypeAlongProgress(b.TypeAlong[i].BestProgress)
		b.TypeAlong[i].Required = false
		b.TypeAlong[i].UpdatedAt = time.Time{}
		filteredTypeAlong = append(filteredTypeAlong, b.TypeAlong[i])
	}
	b.TypeAlong = filteredTypeAlong
	filteredCards := make([]ProblemMemoryCardDTO, 0, len(b.MemoryCards))
	seenCards := make(map[string]bool, len(b.MemoryCards))
	for i := range b.MemoryCards {
		card := b.MemoryCards[i]
		if err := normalizeProblemMemoryCard(&card, now); err != nil {
			continue
		}
		if isMemoryHouseProblemID(card.ProblemID) || seenCards[card.ProblemID] {
			continue
		}
		seenCards[card.ProblemID] = true
		filteredCards = append(filteredCards, card)
	}
	b.MemoryCards = filteredCards
	filteredChoices := make([]MemoryRoomChoiceDTO, 0, len(b.MemoryRoomChoices))
	seenChoices := make(map[string]bool, len(b.MemoryRoomChoices))
	for i := range b.MemoryRoomChoices {
		choice := b.MemoryRoomChoices[i]
		if err := normalizeMemoryRoomChoice(&choice, now); err != nil {
			continue
		}
		if seenChoices[choice.ItemID] {
			continue
		}
		seenChoices[choice.ItemID] = true
		filteredChoices = append(filteredChoices, choice)
	}
	b.MemoryRoomChoices = filteredChoices
	return 0, ""
}

func clampImportedActivity(days []ActivityDayDTO) []ActivityDayDTO {
	latestLocalDay := time.Now().UTC().AddDate(0, 0, 1).Format(dayLayout)
	out := make([]ActivityDayDTO, 0, len(days))
	for _, d := range days {
		if d.Count <= 0 || d.Date > latestLocalDay || !validActivityDay(d.Date) {
			continue
		}
		if d.Count > maxActivityDayCount {
			d.Count = maxActivityDayCount
		}
		out = append(out, d)
	}
	return out
}

func (b *guestImportBody) clampFutureClocks(now time.Time) {
	for i := range b.Progress {
		if at := b.Progress[i].LastAttemptAt; at != nil && syncTimeTooFarAhead(*at, now) {
			clamped := now
			b.Progress[i].LastAttemptAt = &clamped
		}
	}
	for i := range b.Notes {
		if syncTimeTooFarAhead(b.Notes[i].UpdatedAt, now) {
			b.Notes[i].UpdatedAt = now
		}
	}
}

func (b guestImportBody) snapshot() GuestSnapshot {
	snapshot := GuestSnapshot{
		Progress: clampProgressCounters(
			stripClientProgressTrust(withoutMemoryHouseProgress(b.Progress)),
		),
		Reviews:           withoutMemoryHouseReviews(b.Reviews),
		Notes:             b.Notes,
		Bookmarks:         b.Bookmarks,
		ProblemTags:       b.ProblemTags,
		Enrollments:       stripEnrollmentCompletion(b.Enrollments),
		Reads:             stampLessonReadTimes(b.Reads, time.Now().UTC()),
		Assessments:       withoutNeutralAssessments(stripServerGradingState(b.Assessments)),
		Activity:          clampImportedActivity(b.Activity),
		TypeAlong:         b.TypeAlong,
		MemoryCards:       b.MemoryCards,
		MemoryRoomChoices: b.MemoryRoomChoices,
	}
	if b.MemoryLanguage != nil {
		snapshot.MemoryLanguage = &MemoryLanguageProgressDTO{
			Version:              b.MemoryLanguage.Version,
			CompletedQuestionIDs: append([]string(nil), b.MemoryLanguage.CompletedQuestionIDs...),
		}
	}
	return snapshot
}

func withoutMemoryHouseProgress(items []ProblemProgressDTO) []ProblemProgressDTO {
	out := make([]ProblemProgressDTO, 0, len(items))
	for _, item := range items {
		if !isMemoryHouseProblemID(item.ProblemID) {
			out = append(out, item)
		}
	}
	return out
}

func withoutMemoryHouseReviews(items []ReviewCardDTO) []ReviewCardDTO {
	out := make([]ReviewCardDTO, 0, len(items))
	for _, item := range items {
		if !isMemoryHouseProblemID(item.ProblemID) {
			out = append(out, item)
		}
	}
	return out
}

func withoutMemoryHouseMemoryCards(items []ProblemMemoryCardDTO) []ProblemMemoryCardDTO {
	out := make([]ProblemMemoryCardDTO, 0, len(items))
	for _, item := range items {
		if !isMemoryHouseProblemID(item.ProblemID) {
			out = append(out, item)
		}
	}
	return out
}

func guestImportCatalogItemIDs(snapshot GuestSnapshot) []string {
	n := len(snapshot.Notes) + len(snapshot.Enrollments) + len(snapshot.TypeAlong) +
		len(snapshot.MemoryRoomChoices)
	ids := make([]string, 0, n)
	for _, item := range snapshot.Notes {
		ids = append(ids, item.ItemID)
	}
	for _, item := range snapshot.Enrollments {
		if item.LastItemID != "" {
			ids = append(ids, item.LastItemID)
		}
	}
	for _, item := range snapshot.TypeAlong {
		ids = append(ids, item.ItemID)
	}
	for _, item := range snapshot.MemoryRoomChoices {
		ids = append(ids, item.ItemID)
	}
	return ids
}

func guestImportMarkItemIDs(snapshot GuestSnapshot) []string {
	ids := make([]string, 0, len(snapshot.Bookmarks)+len(snapshot.ProblemTags))
	ids = append(ids, snapshot.Bookmarks...)
	for _, item := range snapshot.ProblemTags {
		ids = append(ids, item.ItemID)
	}
	return ids
}

func guestImportProblemIDs(snapshot GuestSnapshot) []string {
	ids := make([]string, 0, len(snapshot.Progress)+len(snapshot.Reviews)+len(snapshot.MemoryCards))
	for _, item := range snapshot.Progress {
		if !isDojoProgressID(item.ProblemID) {
			ids = append(ids, item.ProblemID)
		}
	}
	for _, item := range snapshot.Reviews {
		ids = append(ids, item.ProblemID)
	}
	for _, item := range snapshot.MemoryCards {
		ids = append(ids, item.ProblemID)
	}
	return ids
}

func (h *Handler) guestImportProblemLocks(
	ctx context.Context, owner *identitykit.Profile, ids []string,
) (map[string]bool, error) {
	if h.problemGate == nil {
		locked := make(map[string]bool, len(ids))
		for _, id := range ids {
			locked[id] = true
		}
		return locked, nil
	}
	return h.problemLockVerdicts(ctx, owner, ids)
}

func filterGuestImportNotes(items []NoteDTO, locked map[string]bool) []NoteDTO {
	kept := make([]NoteDTO, 0, len(items))
	for _, item := range items {
		if item.ItemID == scratchPadItemID || !locked[item.ItemID] {
			kept = append(kept, item)
		}
	}
	return kept
}

func filterGuestImportTypeAlong(items []TypeAlongProgressDTO, locked map[string]bool) []TypeAlongProgressDTO {
	kept := make([]TypeAlongProgressDTO, 0, len(items))
	for _, item := range items {
		if !locked[item.ItemID] {
			kept = append(kept, item)
		}
	}
	return kept
}

func filterGuestImportMemoryCards(items []ProblemMemoryCardDTO, locked map[string]bool) []ProblemMemoryCardDTO {
	if len(items) == 0 {
		return items
	}
	kept := make([]ProblemMemoryCardDTO, 0, len(items))
	for _, item := range items {
		isLocked, known := locked[item.ProblemID]
		if !known || isLocked {
			continue
		}
		kept = append(kept, item)
	}
	return kept
}

func filterGuestImportMemoryRoomChoices(items []MemoryRoomChoiceDTO, locked map[string]bool) []MemoryRoomChoiceDTO {
	kept := make([]MemoryRoomChoiceDTO, 0, len(items))
	for _, item := range items {
		if !locked[item.ItemID] {
			kept = append(kept, item)
		}
	}
	return kept
}

func filterGuestImportBookmarks(items []string, locked map[string]bool) []string {
	kept := make([]string, 0, len(items))
	for _, itemID := range items {
		if !locked[itemID] {
			kept = append(kept, itemID)
		}
	}
	return kept
}

func filterGuestImportProblemTags(items []ProblemTagDTO, locked map[string]bool) []ProblemTagDTO {
	kept := make([]ProblemTagDTO, 0, len(items))
	for _, item := range items {
		if !locked[item.ItemID] {
			kept = append(kept, item)
		}
	}
	return kept
}

func filterGuestImportEnrollmentPositions(items []EnrollmentDTO, locked map[string]bool) []EnrollmentDTO {
	for i := range items {
		if locked[items[i].LastItemID] {
			items[i].LastItemID = ""
		}
	}
	return items
}

func filterGuestImportProgress(items []ProblemProgressDTO, locked map[string]bool, allowDojo bool) []ProblemProgressDTO {
	if len(items) == 0 {
		return items
	}
	kept := make([]ProblemProgressDTO, 0, len(items))
	for _, item := range items {
		if isDojoProgressID(item.ProblemID) {
			if allowDojo {
				kept = append(kept, item)
			}
			continue
		}
		isLocked, known := locked[item.ProblemID]
		if !known || isLocked {
			continue
		}
		kept = append(kept, item)
	}
	return kept
}

func filterGuestImportReviews(items []ReviewCardDTO, locked map[string]bool) []ReviewCardDTO {
	if len(items) == 0 {
		return items
	}
	kept := make([]ReviewCardDTO, 0, len(items))
	for _, item := range items {
		isLocked, known := locked[item.ProblemID]
		if !known || isLocked {
			continue
		}
		kept = append(kept, item)
	}
	return kept
}

func (h *Handler) filterGuestImportReads(
	ctx context.Context, owner *identitykit.Profile, items []LessonReadDTO,
) ([]LessonReadDTO, error) {
	if len(items) == 0 {
		return items, nil
	}
	ids := make([]string, 0, len(items))
	for _, read := range items {
		if id := strings.TrimSpace(read.ItemID); id != "" {
			ids = append(ids, id)
		}
	}
	published, err := h.repo.PublishedReadingIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	locked, err := h.resolveReadLocks(ctx, owner, published)
	if err != nil {
		return nil, fmt.Errorf("%w: %w", errProblemGateUnavailable, err)
	}
	kept := make([]LessonReadDTO, 0, len(items))
	for _, read := range items {
		if _, ok := published[read.ItemID]; !ok {
			continue
		}
		if readLocked(locked, read.ItemID) {
			continue
		}
		kept = append(kept, read)
	}
	return kept, nil
}
