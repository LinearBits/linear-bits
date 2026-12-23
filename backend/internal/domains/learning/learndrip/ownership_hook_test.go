//go:build integration

package learndrip

import "github.com/LinearBits/linear-bits/internal/platform/database"

// TestOwnership gives a worker the server's owner ports. internal/app owns
// them and imports this package, so the external test package fills it in.
var TestOwnership func(db *database.DB) []WorkerOption
