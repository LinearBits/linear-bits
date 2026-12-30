//go:build integration && jobs_embedded && !no_jobs

package secretrekey

import (
	jobsmigrations "github.com/LinearBits/linear-job/db/migrations"

	"github.com/LinearBits/linear-bits/shared/migrate"
)

func init() {
	migrate.RegisterModuleFS("jobs", jobsmigrations.FS())
}
