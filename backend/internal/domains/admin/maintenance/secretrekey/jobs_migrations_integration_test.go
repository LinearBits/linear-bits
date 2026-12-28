//go:build integration && jobs_embedded && !no_jobs

package secretrekey

import (
	"github.com/LinearBits/linear-bits/shared/migrate"
	jobsmigrations "github.com/LinearBits/linear-job/db/migrations"
)

func init() {
	migrate.RegisterModuleFS("jobs", jobsmigrations.FS())
}
