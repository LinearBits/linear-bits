//go:build integration && erp_embedded && !no_erp

package database

import (
	"github.com/LinearBits/linear-bits/shared/migrate"
	erpmigrations "github.com/LinearBits/linear-erp/db/migrations"
)

func init() {
	migrate.RegisterModuleFS("erp", erpmigrations.FS())
}
