package admin_test

import (
	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
)

func init() {
	admin.TestOwnership = app.AdminOwnership
	admin.TestReferralOwnership = app.AdminReferralOwnership
}
