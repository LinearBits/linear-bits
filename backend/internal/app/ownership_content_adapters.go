package app

import (
	"context"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
)

type courseProgressMigratorAdapter struct{}

func (courseProgressMigratorAdapter) MoveCourseProgressTx(
	ctx context.Context,
	tx pgx.Tx,
	previous, current, draftPrevious, draftCurrent []string,
	sourceCourseID, targetCourseID string,
) error {
	return learning.MoveCourseProgressTx(ctx, tx, previous, current, draftPrevious, draftCurrent, sourceCourseID, targetCourseID)
}

func (courseProgressMigratorAdapter) RenameCourseItemsTx(
	ctx context.Context,
	tx pgx.Tx,
	previous, current, draftPrevious, draftCurrent []string,
	courseID string,
) error {
	return learning.RenameCourseItemsTx(ctx, tx, previous, current, draftPrevious, draftCurrent, courseID)
}
