// Package basebootstrap embeds the minimal base/001_extensions_and_ledger.sql
// bootstrap required when ERP or Jobs runs against its own standalone database.
package basebootstrap

import (
	"embed"
	"io/fs"
)

//go:embed base/*.sql
var rawFS embed.FS

// FS returns an fs.FS rooted at the directory containing `base/001_*.sql`.
func FS() fs.FS {
	return rawFS
}
