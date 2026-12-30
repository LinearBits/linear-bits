package learning

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/domains/learning/learning/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func problemMemoryCardFromRow(row sqlcgen.LearnProblemMemoryCard) (ProblemMemoryCardDTO, error) {
	card := ProblemMemoryCardDTO{
		ProblemID: row.ProblemID,
		UpdatedAt: utc(row.UpdatedAt),
	}
	if row.PersonalUpdatedAt.Valid {
		card.Personal = &ProblemMemoryPersonalDTO{
			Title:     row.PersonalTitle.String,
			Body:      row.PersonalBody.String,
			UpdatedAt: utc(row.PersonalUpdatedAt),
		}
	}
	if row.SceneUpdatedAt.Valid {
		var document problemMemorySceneDocument
		if err := json.Unmarshal(row.Scene, &document); err != nil {
			return ProblemMemoryCardDTO{}, err
		}
		card.Scene = &ProblemMemorySceneDTO{
			Version:    document.Version,
			Title:      document.Title,
			Note:       document.Note,
			Background: document.Background,
			TemplateID: document.TemplateID,
			Shapes:     document.Shapes,
			UpdatedAt:  utc(row.SceneUpdatedAt),
		}
	}
	return card, nil
}

func (r *Repository) ListProblemMemoryCards(
	ctx context.Context,
	ownerID string,
	limit int,
) ([]ProblemMemoryCardDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	if limit <= 0 || limit > maxProblemMemoryCardsPush {
		limit = maxProblemMemoryCardsPush
	}
	rows, err := r.queries().ListProblemMemoryCards(ctx, sqlcgen.ListProblemMemoryCardsParams{
		ProfileID: uid,
		Lim:       int32(limit),
	})
	if err != nil {
		return nil, err
	}
	out := make([]ProblemMemoryCardDTO, 0, len(rows))
	for _, row := range rows {
		card, err := problemMemoryCardFromRow(row)
		if err != nil {
			return nil, err
		}
		out = append(out, card)
	}
	return out, nil
}

// UpsertProblemMemoryCards pipelines every personal write and every scene
// write as its own single-round-trip pgx.Batch (sqlcgen.UpsertProblemMemory-
// PersonalBatch / ...SceneBatch), instead of up to two round trips per card.
//
// This is safe to split from the original per-card interleaved order because
// UpsertProblemMemoryPersonal and UpsertProblemMemoryScene write disjoint
// column sets on problem_memory_cards (personal_title/personal_body/
// personal_updated_at vs scene/scene_updated_at; both also touch updated_at,
// but idempotently to now()) — a card's personal write and its own scene
// write never conflict, so running every card's personal write before every
// card's scene write produces the identical merged row a per-card interleaved
// loop would have. When a card has both, the scene batch (which runs second,
// in the same transaction) returns the fully-merged row for it.
func (r *Repository) UpsertProblemMemoryCards(
	ctx context.Context,
	ownerID string,
	cards []ProblemMemoryCardDTO,
) ([]ProblemMemoryCardDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	out, err := upsertProblemMemoryCardRows(ctx, tx, uid, cards)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return out, nil
}

// upsertProblemMemoryCardRows is the transaction-scoped writer ImportGuestSnapshot
// shares with UpsertProblemMemoryCards. Validation stays here so a card with no
// content still fails before any batch is queued.
func upsertProblemMemoryCardRows(
	ctx context.Context,
	conn sqlcgen.BatchSender,
	uid pgtype.UUID,
	cards []ProblemMemoryCardDTO,
) ([]ProblemMemoryCardDTO, error) {
	if len(cards) == 0 {
		return nil, nil
	}
	var personalArgs []sqlcgen.UpsertProblemMemoryPersonalParams
	var personalIdx []int
	var sceneArgs []sqlcgen.UpsertProblemMemorySceneParams
	var sceneIdx []int
	for i, card := range cards {
		if card.Personal == nil && card.Scene == nil {
			return nil, errors.New("problem memory card has no content")
		}
		if card.Personal != nil {
			personalArgs = append(personalArgs, sqlcgen.UpsertProblemMemoryPersonalParams{
				ProfileID:         uid,
				ProblemID:         card.ProblemID,
				PersonalTitle:     pgtype.Text{String: card.Personal.Title, Valid: true},
				PersonalBody:      pgtype.Text{String: card.Personal.Body, Valid: true},
				PersonalUpdatedAt: pgTime(card.Personal.UpdatedAt),
			})
			personalIdx = append(personalIdx, i)
		}
		if card.Scene != nil {
			raw, marshalErr := json.Marshal(card.Scene.document())
			if marshalErr != nil {
				return nil, marshalErr
			}
			sceneArgs = append(sceneArgs, sqlcgen.UpsertProblemMemorySceneParams{
				ProfileID:      uid,
				ProblemID:      card.ProblemID,
				Scene:          raw,
				SceneUpdatedAt: pgTime(card.Scene.UpdatedAt),
			})
			sceneIdx = append(sceneIdx, i)
		}
	}

	rowByCard := make([]sqlcgen.LearnProblemMemoryCard, len(cards))
	written := make([]bool, len(cards))

	personalRows, err := sqlcgen.UpsertProblemMemoryPersonalBatch(ctx, conn, personalArgs)
	if err != nil {
		return nil, err
	}
	for k, row := range personalRows {
		i := personalIdx[k]
		rowByCard[i] = row
		written[i] = true
	}

	sceneRows, err := sqlcgen.UpsertProblemMemorySceneBatch(ctx, conn, sceneArgs)
	if err != nil {
		return nil, err
	}
	for k, row := range sceneRows {
		i := sceneIdx[k]
		rowByCard[i] = row // supersedes any personal-batch result for the same card — see doc comment.
		written[i] = true
	}

	out := make([]ProblemMemoryCardDTO, 0, len(cards))
	for i := range cards {
		if !written[i] {
			continue // unreachable: every card is validated to have content above.
		}
		merged, err := problemMemoryCardFromRow(rowByCard[i])
		if err != nil {
			return nil, err
		}
		out = append(out, merged)
	}
	return out, nil
}

// ClearProblemMemoryCardSection clears one section ("personal" or "scene") of
// the owner's card for problemID unless it was edited after deletedAt, and
// records the clear so an older copy pushed later is ignored. A card left with
// no section is deleted (the table requires one).
func (r *Repository) ClearProblemMemoryCardSection(
	ctx context.Context, ownerID, problemID, section string, deletedAt time.Time,
) error {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	q := r.q.WithTx(tx)
	at := pgTime(deletedAt)
	if err := q.UpsertSyncTombstone(ctx, sqlcgen.UpsertSyncTombstoneParams{
		ProfileID:  uid,
		Collection: tombstoneMemoryCards,
		ItemID:     problemID,
		Variant:    section,
		DeletedAt:  at,
	}); err != nil {
		return err
	}
	personal := section == "personal"
	if _, err := q.DeleteProblemMemoryCardSection(ctx, sqlcgen.DeleteProblemMemoryCardSectionParams{
		Personal: personal, ProfileID: uid, ProblemID: problemID, DeletedAt: at,
	}); err != nil {
		return err
	}
	if _, err := q.ClearProblemMemorySection(ctx, sqlcgen.ClearProblemMemorySectionParams{
		Personal: personal, ProfileID: uid, ProblemID: problemID, DeletedAt: at,
	}); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
