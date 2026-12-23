package app

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/career/calendly"
	"github.com/LinearBits/linear-bits/internal/domains/career/interview"
	"github.com/LinearBits/linear-bits/internal/domains/collab/canvas"
	"github.com/LinearBits/linear-bits/internal/domains/collab/collab"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgtype"
)

func roomClaimGuards() collab.RoomClaimGuards {
	profiles := profile.NewBillingProfileStore()
	return collab.RoomClaimGuards{
		PersonalTenantID:             profiles.PersonalTenantID,
		InterviewRoomClaimed:         interview.RoomCodeClaimed,
		PersonalRoomClaimedByOther:   profiles.PersonalRoomCodeClaimedByOther,
		FilterProtectedInterviewDocs: interview.FilterProtectedYjsDocs,
		FilterPersonalRoomCodes:      profiles.FilterPersonalRoomCodes,
	}
}

func newCalendlyRepository(db *database.DB, extra ...calendly.RepositoryOption) *calendly.Repository {
	opts := make([]calendly.RepositoryOption, 0, 3+len(extra))
	opts = append(opts,
		calendly.WithProfilePort(profile.NewBillingProfileStore()),
		calendly.WithPhoneVerifier(auth.HasVerifiedPhone),
		calendly.WithBookingSessionEnder(func(ctx context.Context, q database.DBTX, bookingID, linkedSessionID string) ([]calendly.EndedSessionRef, error) {
			refs, err := interview.EndSessionsForBookingTx(ctx, q, bookingID, linkedSessionID)
			if err != nil {
				return nil, err
			}
			out := make([]calendly.EndedSessionRef, 0, len(refs))
			for _, ref := range refs {
				out = append(out, calendly.EndedSessionRef{ID: ref.ID, RoomCode: ref.RoomCode})
			}
			return out, nil
		}),
	)
	opts = append(opts, extra...)
	return calendly.NewRepository(db, opts...)
}

func newCanvasRepository(db *database.DB) *canvas.Repository {
	return canvas.NewRepository(db, canvas.WithBoardStore(canvasBoardAdapter{
		store: collab.NewCanvasBoardStore(db, roomClaimGuards()),
	}))
}

type canvasBoardAdapter struct {
	store *collab.CanvasBoardStore
}

func (a canvasBoardAdapter) CreateCanvasWithLimit(ctx context.Context, ownerID, title string, doc json.RawMessage, roomCode *string, maxCanvases int) (string, time.Time, error) {
	id, updated, err := a.store.CreateCanvasWithLimit(ctx, ownerID, title, doc, roomCode, maxCanvases)
	if errors.Is(err, collab.ErrCanvasLimit) {
		return "", time.Time{}, canvas.ErrCanvasLimit
	}
	return id, updated, err
}

func (a canvasBoardAdapter) GetCanvas(ctx context.Context, id string) (*canvas.Canvas, error) {
	rec, err := a.store.GetCanvas(ctx, id)
	if err != nil || rec == nil {
		return nil, err
	}
	return &canvas.Canvas{
		ID:             rec.ID,
		OwnerProfileID: rec.OwnerProfileID,
		RoomCode:       rec.RoomCode,
		Title:          rec.Title,
		Doc:            rec.Doc,
		UpdatedAt:      rec.UpdatedAt,
	}, nil
}

func (a canvasBoardAdapter) UpdateCanvas(ctx context.Context, id, ownerID string, doc json.RawMessage, title, roomCode *string, expectedUpdatedAt *time.Time) (time.Time, bool, error) {
	updated, found, err := a.store.UpdateCanvas(ctx, id, ownerID, doc, title, roomCode, expectedUpdatedAt)
	var stale *collab.StaleCanvasError
	if errors.As(err, &stale) {
		return updated, found, &canvas.StaleCanvasError{UpdatedAt: stale.UpdatedAt}
	}
	return updated, found, err
}

func (a canvasBoardAdapter) ListCanvases(ctx context.Context, ownerID string, before *canvas.CanvasCursor, limit int) ([]canvas.CanvasSummary, error) {
	var cur *collab.CanvasCursor
	if before != nil {
		cur = &collab.CanvasCursor{UpdatedAt: before.UpdatedAt, ID: before.ID}
	}
	rows, err := a.store.ListCanvases(ctx, ownerID, cur, limit)
	if err != nil {
		return nil, err
	}
	out := make([]canvas.CanvasSummary, 0, len(rows))
	for _, r := range rows {
		out = append(out, canvas.CanvasSummary{
			ID:         r.ID,
			Title:      r.Title,
			RoomCode:   r.RoomCode,
			UpdatedAt:  r.UpdatedAt,
			ArchivedAt: r.ArchivedAt,
		})
	}
	return out, nil
}

func (a canvasBoardAdapter) DeleteCanvasAndPurgedDoc(ctx context.Context, id, ownerID string) (bool, string, error) {
	return a.store.DeleteCanvasAndPurgedDoc(ctx, id, ownerID)
}

func (a canvasBoardAdapter) UpdateCanvasArchived(ctx context.Context, id, ownerID string, archived bool) (*time.Time, bool, error) {
	return a.store.UpdateCanvasArchived(ctx, id, ownerID, archived)
}

type entitlementSubscriptionItemsAdapter struct{}

func (entitlementSubscriptionItemsAdapter) ListBillableAddonSubscriptionIDs(ctx context.Context, q database.DBTX, uid pgtype.UUID) ([]string, error) {
	return entitlement.ListBillableAddonSubscriptionIDs(ctx, q, uid)
}

func newEntitlementEngine(db *database.DB) *entitlement.Engine {
	return entitlement.NewEngine(
		db,
		entitlement.WithCatalogSource(billing.NewCatalogStore(db)),
		entitlement.WithProfileLocker(profile.NewBillingProfileStore()),
	)
}

type learningValueSummaryAdapter struct {
	repo *learning.Repository
}

func (a learningValueSummaryAdapter) QueryBillingValueMetrics(ctx context.Context, profileID string) (billing.BillingValueMetrics, error) {
	if a.repo == nil {
		return billing.BillingValueMetrics{}, nil
	}
	solved, mastered, bestStreak, err := a.repo.ResumePortfolioProgress(ctx, profileID)
	if err != nil {
		return billing.BillingValueMetrics{}, err
	}
	now := time.Now().UTC()
	_, _, openMistakes, err := a.repo.WeeklyLearningProgress(ctx, profileID, time.Time{}, now)
	if err != nil {
		return billing.BillingValueMetrics{}, err
	}
	due, err := a.repo.ListDueReviews(ctx, profileID, now, 5000)
	if err != nil {
		return billing.BillingValueMetrics{}, err
	}
	today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)
	days, err := a.repo.ListActivityDays(ctx, profileID, today.AddDate(0, 0, -29), time.UTC)
	if err != nil {
		return billing.BillingValueMetrics{}, err
	}
	activeDays30 := 0
	for _, d := range days {
		if !d.After(today) {
			activeDays30++
		}
	}
	return billing.BillingValueMetrics{
		SolvedProblems:      solved,
		MasteredProblems:    mastered,
		BestStreakDays:      bestStreak,
		DueReviews:          len(due),
		ActiveDays30:        activeDays30,
		MistakeJournalCount: openMistakes,
	}, nil
}

type lateBillingValueSummary struct {
	source billing.ValueSummaryStore
}

func (l *lateBillingValueSummary) QueryBillingValueMetrics(ctx context.Context, profileID string) (billing.BillingValueMetrics, error) {
	if l == nil || l.source == nil {
		return billing.BillingValueMetrics{}, nil
	}
	return l.source.QueryBillingValueMetrics(ctx, profileID)
}
