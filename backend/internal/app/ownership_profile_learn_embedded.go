//go:build !no_learn

package app

import (
	"context"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/domains/learning/techskills"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/media/storage"
)

func AdminOwnershipWithMedia(db *database.DB, mediaStore storage.Storage) admin.HandlerOption {
	h1, h2 := admin.WithH1Ports(newAdminH1Ports(db, mediaStore)), admin.WithH2Ports(newAdminH2Ports(db))
	return func(h *admin.Handler) {
		h1(h)
		h2(h)
	}
}

func AdminReferralOwnership(db *database.DB) admin.ReferralRewardWorkerOption {
	owners := admin.WithReferralOwnershipPorts(adminProfileAdapter{db: db}, adminBillingAdapter{db: db})
	learningOpt := admin.WithReferralLearningPort(adminLearningAdapter{db: db})
	return func(w *admin.ReferralRewardWorker) {
		owners(w)
		learningOpt(w)
	}
}

func adminH1RewardBalancesByIDs(ctx context.Context, db *database.DB, ids []string) (map[string]struct{ XP, Level int }, error) {
	rows, err := learning.RewardBalancesByIDs(ctx, db.Pool(), ids)
	if err != nil {
		return nil, err
	}
	out := make(map[string]struct{ XP, Level int }, len(rows))
	for id, r := range rows {
		out[id] = struct{ XP, Level int }{XP: r.XP, Level: r.Level}
	}
	return out, nil
}

func adminH1LockLearnerXP(ctx context.Context, tx pgx.Tx, uid pgtype.UUID) (int, error) {
	return learning.LockLearnerForXP(ctx, tx, uid)
}

func adminH1AdjustLearnerXPTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID, delta int) (int, error) {
	return learning.AdjustLearnerXPTx(ctx, tx, uid, delta)
}

func adminH1LearnerRewardBalance(ctx context.Context, db *database.DB, uid pgtype.UUID) (int, error) {
	xp, _, err := learning.LearnerRewardBalance(ctx, db.Pool(), database.PgUUIDString(uid))
	return xp, err
}

func eraseLearnQuestionInvitationsByEmail(ctx context.Context, exec profile.Execer, verifiedEmail string) error {
	return techskills.EraseQuestionInvitationsByEmail(ctx, exec, verifiedEmail)
}

func loadProfileRewardBalances(ctx context.Context, db *database.DB, userIDs []string) (map[string]profile.RewardBalance, error) {
	rewards, err := learning.RewardBalancesByIDs(ctx, db.Pool(), userIDs)
	if err != nil {
		return nil, err
	}
	out := make(map[string]profile.RewardBalance, len(rewards))
	for id, r := range rewards {
		out[id] = profile.RewardBalance{XP: r.XP, Level: r.Level}
	}
	return out, nil
}
