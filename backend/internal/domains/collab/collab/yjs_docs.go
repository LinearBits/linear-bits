package collab

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

const maxActiveYjsDocsScan = 50_000

// DeleteDocumentByNameTx removes a single persisted Yjs document inside the
// caller's transaction so domain deletes (such as interview session erasure)
// stay atomic without referencing collab.yjs_documents outside collab.
func DeleteDocumentByNameTx(ctx context.Context, tx pgx.Tx, name string) error {
	if tx == nil || name == "" {
		return nil
	}
	_, err := tx.Exec(ctx, `delete from collab.yjs_documents where name = $1`, name)
	return err
}

// ActiveDocumentNamesSince returns names of Yjs documents updated at or after
// cutoff. If more than maxActiveYjsDocsScan documents match, it returns an
// error so callers fail closed instead of skipping protection on an active board.
func ActiveDocumentNamesSince(ctx context.Context, db *database.DB, cutoff time.Time) ([]string, error) {
	rows, err := db.Pool().Query(ctx, `
select name from collab.yjs_documents
where updated_at >= $1
limit $2`, cutoff, maxActiveYjsDocsScan)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	names := make([]string, 0)
	for rows.Next() {
		var name string
		if err := rows.Scan(&name); err != nil {
			return nil, err
		}
		names = append(names, name)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if len(names) >= maxActiveYjsDocsScan {
		return nil, fmt.Errorf("collab: active yjs document scan hit safety limit (%d)", maxActiveYjsDocsScan)
	}
	return names, nil
}
