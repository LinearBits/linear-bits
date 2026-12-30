package interview

import (
	"context"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// AdminTableSessions and AdminTableParticipants are canonical table names.
const (
	AdminTableSessions     = "collab.interview_sessions"
	AdminTableParticipants = "collab.interview_participants"
)

// LockSessionForAdminUpdate locks one interview session row inside tx.
func LockSessionForAdminUpdate(ctx context.Context, tx pgx.Tx, id string) (status, notes string, found bool, err error) {
	err = tx.QueryRow(ctx,
		`select status, coalesce(notes, '') from collab.interview_sessions where id = $1::uuid for update`, id,
	).Scan(&status, &notes)
	if database.IsNoRows(err) {
		return "", "", false, nil
	}
	if err != nil {
		return "", "", false, err
	}
	return status, notes, true, nil
}

// UpdateSessionForAdminTx applies validated column SET clauses inside tx.
func UpdateSessionForAdminTx(ctx context.Context, tx pgx.Tx, id string, sets []string, args []any) (bool, error) {
	allArgs := append(append([]any{}, args...), id)
	q := fmt.Sprintf("update collab.interview_sessions set %s where id = $%d::uuid", strings.Join(sets, ", "), len(allArgs))
	tag, err := tx.Exec(ctx, q, allArgs...)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

// ResetGuestAdmissionsTx moves approved non-host participants back to pending inside tx.
func ResetGuestAdmissionsTx(ctx context.Context, tx pgx.Tx, sessionID string) error {
	_, err := tx.Exec(ctx, `
update collab.interview_participants
set admission_status = 'pending', last_seen_at = now()
where session_id = $1::uuid and role <> 'host' and admission_status = 'approved'`, sessionID)
	return err
}
