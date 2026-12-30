//go:build ext_study_journal && !no_ext_study_journal

package main

import (
	sjmigrations "github.com/LinearBits/linear-extensions/modules/study-journal/backend/migrations"

	"github.com/LinearBits/linear-bits/shared/migrate"
)

func init() {
	migrate.RegisterModuleFS("study_journal", sjmigrations.FS())
}
