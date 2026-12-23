package admin

import "github.com/LinearBits/linear-bits/internal/platform/database"

// The server's wiring lives in internal/app, which imports this package, so
// only the external test package can reach it. It fills these in before any
// test runs.
var (
	TestOwnership         func(*database.DB) HandlerOption
	TestReferralOwnership func(*database.DB) ReferralRewardWorkerOption
)
