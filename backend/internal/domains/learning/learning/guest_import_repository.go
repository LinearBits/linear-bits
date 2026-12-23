package learning

import (
	"context"
	"encoding/json"
	"errors"
	"maps"

	"github.com/LinearBits/linear-bits/internal/platform/database"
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
	q := r.q.WithTx(tx)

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
			readMeta, err := r.loadReadItemMeta(ctx, snapshot.Reads)
			if err != nil {
				return 0, err
			}
			out, err := upsertReadRows(ctx, tx, uid, snapshot.Reads, readMeta)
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
		payload := make(map[string]any, len(replay.Payload)+len(counts))
		maps.Copy(payload, replay.Payload)
		for section, n := range counts {
			payload[section] = n
		}
		raw, err := json.Marshal(payload)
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
