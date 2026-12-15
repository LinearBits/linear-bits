# Collaboration documents

`collab/` mints collab tokens and answers the relay's authorization re-checks, `collabrelay/` embeds
the Hocuspocus relay, and `canvas/` stores saved canvases. Live documents are Yjs state in
`yjs_documents`. The board behaviour built on them is in
[the interview surface README](../../../../web/src/surfaces/career/interview/README.md).

## Document storage and retention

`yjs_documents` is keyed by room code and has no foreign key to `canvases`. Deleting a canvas
removes its document in the same statement, and account erasure removes the documents behind every
canvas, interview session and personal room the person owns (and replaces their personal room code)
in the same transaction. A canvas's document goes only when the server minted its room code
(`crm_ops.collab_boards.room_code_minted`) and no other canvas, another owner's interview or
another profile's personal room claims the code: a canvas saved by an older client names the room it
was saved from, often a freeform room other people still use, so its board is left to the retention
sweeper. The retention sweeper reclaims freeform rooms and interviews after `YJS_RETENTION_DAYS` (90
by default) without a write; it excludes account-owned study boards so their shared cards and
discussions remain available until account erasure. Age is the only available signal for freeform
rooms, and it deletes the only copy of a board, so the window will not be configured below 7 days.
