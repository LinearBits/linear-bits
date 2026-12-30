package learning

import (
	"context"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/domains/learning/learning/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func memoryRoomChoiceFromRow(row sqlcgen.LearnMemoryRoomChoice) MemoryRoomChoiceDTO {
	return MemoryRoomChoiceDTO{
		ItemID:    row.ItemID,
		RoomID:    row.RoomID,
		ChosenAt:  utc(row.ChosenAt),
		UpdatedAt: utc(row.UpdatedAt),
	}
}

func (r *Repository) ListMemoryRoomChoices(
	ctx context.Context,
	ownerID string,
	limit int,
) ([]MemoryRoomChoiceDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	if limit <= 0 || limit > maxMemoryRoomChoicesPush {
		limit = maxMemoryRoomChoicesPush
	}
	rows, err := r.q.ListMemoryRoomChoices(ctx, sqlcgen.ListMemoryRoomChoicesParams{
		ProfileID: uid,
		Lim:       int32(limit),
	})
	if err != nil {
		return nil, err
	}
	out := make([]MemoryRoomChoiceDTO, 0, len(rows))
	for _, row := range rows {
		out = append(out, memoryRoomChoiceFromRow(row))
	}
	return out, nil
}

func (r *Repository) UpsertMemoryRoomChoices(
	ctx context.Context,
	ownerID string,
	choices []MemoryRoomChoiceDTO,
) ([]MemoryRoomChoiceDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if err := lockLearnerSet(ctx, tx, "memory-room-choices", ownerID); err != nil {
		return nil, err
	}
	out, err := upsertMemoryRoomChoiceRows(ctx, tx, uid, choices)
	if err != nil {
		return nil, err
	}
	if _, err := tx.Exec(ctx, `
delete from learn.memory_room_choices c
using (
  select item_id
  from learn.memory_room_choices
  where profile_id = $1
  order by chosen_at desc, updated_at desc, item_id
  offset $2
) doomed
where c.profile_id = $1 and c.item_id = doomed.item_id`,
		uid, maxMemoryRoomChoicesPush,
	); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return out, nil
}

// upsertMemoryRoomChoiceRows is the transaction-scoped writer ImportGuestSnapshot
// shares with UpsertMemoryRoomChoices. Pipelined via pgx.Batch so a full push
// (up to maxMemoryRoomChoicesPush rows) is one round-trip.
func upsertMemoryRoomChoiceRows(
	ctx context.Context,
	conn sqlcgen.BatchSender,
	uid pgtype.UUID,
	choices []MemoryRoomChoiceDTO,
) ([]MemoryRoomChoiceDTO, error) {
	if len(choices) == 0 {
		return nil, nil
	}
	args := make([]sqlcgen.UpsertMemoryRoomChoiceParams, len(choices))
	for i, choice := range choices {
		args[i] = sqlcgen.UpsertMemoryRoomChoiceParams{
			ProfileID: uid,
			ItemID:    choice.ItemID,
			RoomID:    choice.RoomID,
			ChosenAt:  pgTime(choice.ChosenAt),
		}
	}
	rows, err := sqlcgen.UpsertMemoryRoomChoiceBatch(ctx, conn, args)
	if err != nil {
		return nil, err
	}
	out := make([]MemoryRoomChoiceDTO, 0, len(rows))
	for _, row := range rows {
		out = append(out, memoryRoomChoiceFromRow(row))
	}
	return out, nil
}
