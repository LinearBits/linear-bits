package app

import (
	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// AdminOwnership gives the admin console its access to the tables other
// domains own. It is exported so the console's database tests run against the
// same wiring as the server.
func AdminOwnership(db *database.DB) admin.HandlerOption {
	h1, h2 := admin.WithH1Ports(newAdminH1Ports(db)), admin.WithH2Ports(newAdminH2Ports(db))
	return func(h *admin.Handler) {
		h1(h)
		h2(h)
	}
}

// AdminReferralOwnership is AdminOwnership for the referral reward worker.
func AdminReferralOwnership(db *database.DB) admin.ReferralRewardWorkerOption {
	owners := admin.WithReferralOwnershipPorts(adminProfileAdapter{db: db}, adminBillingAdapter{db: db})
	learning := admin.WithReferralLearningPort(adminLearningAdapter{db: db})
	return func(w *admin.ReferralRewardWorker) {
		owners(w)
		learning(w)
	}
}
