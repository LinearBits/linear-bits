package collab

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

// PrivacyPlan is what account erasure and the portability export do with the
// member data in the tables this package owns. internal/app registers it in
// the account-data plan (internal/platform/privacy).
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "collab/collab",
		ErasureRules: []privacy.ErasureRule{
			// The live body of a board — drawings, code, notes — is a row in
			// public.yjs_documents keyed by a name, with no foreign key to anything, so
			// deleting the canvas or the session does not touch it and the retention
			// sweeper only reclaims it after the room has been idle for months (never,
			// while a collaborator keeps writing). This statement names the documents
			// from the rows that are about to be deleted, so it has to run first: the
			// room code the server minted for each canvas they own, the interview:<id>
			// document of each session they own (and any room code that session is
			// bound to), and their personal room. A canvas saved before codes were
			// minted names whatever room its client was in, often a freeform room other
			// people still use, so that board is not theirs to take (migration 361).
			{
				Table: "public.yjs_documents", Column: "name", Action: privacy.ErasureDelete,
				SQL: `delete from public.yjs_documents
		 where name in (
		   select room_code from crm_ops.collab_boards
		    where owner_profile_id = $1 and room_code is not null
		      and (board_kind = 'room' or room_code_minted)
		   union
		   select 'interview:' || id::text from public.interview_sessions
		    where owner_profile_id = $1
		   union
		   select room_code from public.interview_sessions
		    where owner_profile_id = $1 and room_code is not null
		   union
		   select personal_room_code from public.profiles
		    where id = $1 and personal_room_code is not null)`,
				Reason: "The body of every board they own, which the board and session rows below do not carry.",
			},
			{Table: "crm_ops.collab_room_bans", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "crm_ops.collab_boards", Column: "owner_profile_id", Action: privacy.ErasureDelete,
				Reason: "Their own canvases and freeform rooms; their Yjs bodies are deleted by the statement above."},
		},
		ExportQueries: []privacy.ExportQuery{
			{
				Key: "canvases", Table: "crm_ops.collab_boards",
				SQL: `select title, board_kind, room_code, created_at, updated_at from crm_ops.collab_boards
		                where owner_profile_id = $1 order by created_at desc`,
			},
		},
		ExportExempt: map[string]string{
			// Derived or duplicated: exporting them would repeat what another key holds.
			"public.yjs_documents":     "Opaque CRDT updates behind a live board; the board's own JSON is exported with canvases and interview_sessions.",
			"crm_ops.collab_room_bans": "A board owner's removal of this person from their room; another person's moderation decision.",
		},
	}
}
