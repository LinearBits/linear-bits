//go:build integration && erp_embedded && !no_erp

package database

import (
	erpmigrations "github.com/LinearBits/linear-erp/db/migrations"

	"github.com/LinearBits/linear-bits/shared/migrate"
)

func init() {
	migrate.RegisterModuleFS("erp", erpmigrations.FS())
}
