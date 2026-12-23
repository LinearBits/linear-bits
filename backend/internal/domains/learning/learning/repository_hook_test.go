package learning

import (
	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// TestRepository and TestEngine build on the server's owner ports.
// internal/app owns them and imports this package, so the external test
// package fills them in.
var (
	TestRepository func(db *database.DB) *Repository
	TestEngine     func(db *database.DB) *entitlement.Engine
)
