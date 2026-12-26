package collab

import (
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/privacy"
)

// ComposeYjsDeleteSQL assembles the atomic collab.yjs_documents erasure
// statement from domain-owned subquery clauses.
func ComposeYjsDeleteSQL(subqueries ...string) string {
	return `delete from collab.yjs_documents y
		 where y.name in (
		   ` + strings.Join(subqueries, "\n\t\t   union\n\t\t   ") + `)`
}

// PrivacyPlan returns collab's account-data plan using only collab-owned tables.
// Callers composing cross-domain Yjs document erasure pass the assembled SQL to
// PrivacyPlanWithYjsSQL.
func PrivacyPlan() privacy.Plan {
	return PrivacyPlanWithYjsSQL(ComposeYjsDeleteSQL(BoardOwnedRoomDocsSQL(), PersonalRoomOwnedSQL()))
}

// PrivacyPlanWithYjsSQL builds collab's account-data plan with the caller's
// composed yjs_documents erasure statement (combining collab and interview
// room-doc ownership clauses).
func PrivacyPlanWithYjsSQL(yjsDeleteSQL string) privacy.Plan {
	return privacy.Plan{
		Owner: "collab/collab",
		ErasureRules: []privacy.ErasureRule{
			// The live body of a board — drawings, code, notes — is a row in
			// collab.yjs_documents keyed by a name, with no foreign key to anything, so
			// deleting the canvas or the session does not touch it and the retention
			// sweeper only reclaims it after the room has been idle for months (never,
			// while a collaborator keeps writing). This statement names the documents
			// from the rows that are about to be deleted, so it has to run first: the
			// room code the server minted for each canvas they own, the interview:<id>
			// document of each session they own (and any room code that session is
			// bound to), and their personal room. A canvas saved before codes were
			// minted names whatever room its client was in, often a freeform room other
			// people still use, so that board is not theirs to take.
			{
				Table: "collab.yjs_documents", Column: "name", Action: privacy.ErasureDelete,
				SQL:    yjsDeleteSQL,
				Reason: "The body of every board they own, which the board and session rows below do not carry.",
			},
			{Table: "collab.collab_room_bans", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "collab.collab_boards", Column: "owner_profile_id", Action: privacy.ErasureDelete,
				Reason: "Their own canvases and freeform rooms; their Yjs bodies are deleted by the statement above."},
			{
				Table: "collab.collab_profiles", Column: "personal_room_code", Action: privacy.ErasureScrub,
				SQL: `update collab.collab_profiles
   set personal_room_code = (
         select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + get_byte(gen_random_bytes(1), 0) % 32, 1), '')
           from generate_series(1, 12)),
       updated_at = now()
 where user_id = $1`,
				Reason: "The profile code is kept rotating rather than held so anyone holding the old code cannot join their freeform room.",
			},
			{
				Table: "collab.collab_profiles", Column: "user_id", Action: privacy.ErasureRetain,
				Reason: "Personal room capability is rotated in place above; the anonymized account keeps no stale room code.",
			},
		},
		ExportQueries: []privacy.ExportQuery{
			{
				Key: "canvases", Table: "collab.collab_boards",
				SQL: `select title, board_kind, room_code, created_at, updated_at from collab.collab_boards
		                where owner_profile_id = $1 order by created_at desc`,
			},
		},
		ExportExempt: map[string]string{
			// Derived or duplicated: exporting them would repeat what another key holds.
			"collab.yjs_documents":    "Opaque CRDT updates behind a live board; the board's own JSON is exported with canvases and interview_sessions.",
			"collab.collab_room_bans": "A board owner's removal of this person from their room; another person's moderation decision.",
		},
	}
}
