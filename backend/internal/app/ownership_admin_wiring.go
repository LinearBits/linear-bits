package app

import (
	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/media/storage"
)

// AdminOwnership gives the admin console its access to the tables other
// domains own. It is exported so the console's database tests run against the
// same wiring as the server.
func AdminOwnership(db *database.DB) admin.HandlerOption {
	return AdminOwnershipWithMedia(db, nil)
}

// AdminOwnershipWithMedia wires AdminOwnership with shared object storage for
// private error source maps.
func AdminOwnershipWithMedia(db *database.DB, mediaStore storage.Storage) admin.HandlerOption {
	h1, h2 := admin.WithH1Ports(newAdminH1Ports(db, mediaStore)), admin.WithH2Ports(newAdminH2Ports(db))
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
