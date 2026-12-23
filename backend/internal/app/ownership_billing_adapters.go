package app

import (
	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func NewBillingRepository(db *database.DB) *billing.Repository {
	return billing.NewRepository(
		db,
		billing.WithProfileStore(profile.NewBillingProfileStore()),
		billing.WithSubscriptionItemsStore(entitlementSubscriptionItemsAdapter{}),
	)
}

func newBillingPromoCodeStore(db *database.DB) billing.PromoCodes {
	return billing.NewPromoCodeStore(
		db.Pool(),
		billing.WithPromoProfileStore(profile.NewBillingProfileStore()),
		billing.WithPromoPurchaseHistory(entitlement.HasPurchaseHistory),
	)
}

func newBillingCompanyStore(db *database.DB) *billing.CompanyStore {
	return billing.NewCompanyStore(db, billing.WithCompanyProfileStore(profile.NewBillingProfileStore()))
}
