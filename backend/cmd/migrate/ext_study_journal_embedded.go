//go:build ext_study_journal && !no_ext_study_journal

package main

import (
	"github.com/LinearBits/linear-bits/shared/migrate"
	sjmigrations "github.com/LinearBits/linear-extensions/modules/study-journal/backend/migrations"
)

func init() {
	migrate.RegisterModuleFS("study_journal", sjmigrations.FS())
}
