// Package migrations embeds the Study Journal extension SQL migration files.
package migrations

import (
	"embed"
	"io/fs"
)

//go:embed study_journal/*.sql
var rawFS embed.FS

// FS returns an fs.FS rooted at the directory containing `study_journal/*.sql`.
func FS() fs.FS {
	return rawFS
}
