package collab

import (
	"context"
	"errors"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgtype"
)

var (
	errRoomClaimGuardsUnavailable = errors.New("collab: room claim guards are not configured")
)

// RoomClaimGuards supplies cross-owner checks collab needs when claiming a
// room, purging a minted canvas Yjs document, or sweeping idle Yjs documents.
// Every callback accepts database.DBTX so checks execute inside the caller's tx.
type RoomClaimGuards struct {
	PersonalTenantID             func(ctx context.Context, q database.DBTX, profileID string) (pgtype.UUID, error)
	InterviewRoomClaimed         func(ctx context.Context, q database.DBTX, roomCode string) (bool, error)
	PersonalRoomClaimedByOther   func(ctx context.Context, q database.DBTX, roomCode, excludeProfileID string) (bool, error)
	FilterProtectedInterviewDocs func(ctx context.Context, q database.DBTX, docPrefix string, candidates []string) (map[string]bool, error)
	FilterPersonalRoomCodes      func(ctx context.Context, q database.DBTX, candidates []string) (map[string]bool, error)
}

// RoomStoreOption configures optional collaborators on PgRoomStore.
type RoomStoreOption func(*PgRoomStore)

// WithRoomClaimGuards wires interview and profile claim checks onto PgRoomStore.
func WithRoomClaimGuards(guards RoomClaimGuards) RoomStoreOption {
	return func(s *PgRoomStore) { s.guards = guards }
}

// BoardRoomClaimGuardSQL returns the SQL predicate confirming no other
// collab_boards row owned by someone else claims roomExpr (parameterised by $1).
func BoardRoomClaimGuardSQL(roomExpr string) string {
	return `not exists (
		        select 1 from crm_ops.collab_boards other
		        where other.room_code = ` + roomExpr + ` and other.owner_profile_id is not null and other.owner_profile_id is distinct from $1
		      )`
}

// BoardOwnedRoomDocsSQL returns the SQL subquery yielding minted canvas and
// freeform room codes owned by profile $1.
func BoardOwnedRoomDocsSQL(extraGuards ...string) string {
	var b strings.Builder
	b.WriteString(`select cb.room_code from crm_ops.collab_boards cb
		    where cb.owner_profile_id = $1 and cb.room_code is not null
		      and (cb.board_kind = 'room' or cb.room_code_minted)
		      and not exists (
		        select 1 from crm_ops.collab_boards other
		        where other.room_code = cb.room_code and other.owner_profile_id is distinct from $1
		      )`)
	for _, g := range extraGuards {
		b.WriteString("\n\t\t      and ")
		b.WriteString(g)
	}
	return b.String()
}
