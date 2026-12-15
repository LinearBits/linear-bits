# Interview release policy

How the `interview` release flag drains this product, and why it fails open.
The flag contract (definition, propagation, gates) is
[docs/FEATURE-FLAGS.md](../../../../../docs/FEATURE-FLAGS.md); this file holds
the policy that belongs to `interview`. Paths are relative to `backend/` unless
they start with `linear-services/`, which is the repository root.

## Why `interview` fails open

`interview` is `failureMode: 'open'`, and that is a deliberate, load-bearing
choice rather than an oversight. During a config outage — an unreadable override
store, a `/api/config/site` that never answers — the interview product stays
**up**: live boards keep renewing their collab tokens, the booking funnel keeps
reserving, and an operator who flipped the switch off before the outage sees the
product come back on until the config is readable again. The reasoning is that
an interview in progress is a person's scheduled hour with another person, and
dropping it mid-session is worse than serving it during a wobble.

If that ever stops being true, `'closed'` is the honest value — and it is not a
console-sized decision, for a reason worth stating precisely. Flipping it does
not touch any handler's normal path; every route keeps answering from the
resolved value exactly as it does today. What it changes is the outage: the
moment the override store or `/api/config/site` goes unreadable, every interview
surface on both sides goes dark **at once**, including `POST
/api/interviews/{id}/end` and `POST /api/calendly/manage/{t}/cancel` — the two
routes the drain policy below keeps open precisely so a person can finish or
leave. A fail-closed `interview` is a decision to strand live sessions during a
database hiccup, which is why it is written down here rather than left to
whoever edits the registry next.

## Worked example: the `interview` drain policy

Switching `interview` off is a **drain**, not a lockout. The rule in one line:
*everything that creates closes; reads stay open; and a person can always see
and cancel a booking they already have.* A refusal is `503` +
`Retry-After: 60` + `"feature temporarily unavailable"`, byte-identical in
`internal/domains/career/interview`, `internal/domains/career/calendly` and `internal/domains/learning/credential`, so a
booker and a host see one story and neither can tell which handler answered.
`POST /api/collab/token` matches it. `POST /api/collab/authz` does not refuse at
all, and that is the rule holding rather than an exception to it: the relay asks
that route only about connections it already holds, so a refusal there would
sever live rooms instead of draining them — its row below says so. The policy
spans four packages, and the calendly half has two tables — the invitee/owner
API and the operator console, which is the surface that manufactures bookable
links in the first place.

`internal/domains/career/interview` — the record and board API:

| | Route |
|---|---|
| closed | `POST /api/interviews` — new session |
| closed | `POST /api/interviews/token/{token}/join-request` |
| closed | `PATCH /api/interviews/{id}` — the durable board/brief write, *unless* the patch only carries `notes`, `rubric`, `recommendation` and/or `guestLinkEnabled: false` (`interviewPatchDrainSafe`): finishing a debrief or closing the guest link stays open, and any other field — or turning the link back on — closes |
| closed | `POST /api/interviews/{id}/reopen` — restarts an ended session |
| closed | `POST /api/interviews/{id}/rotate-token` — mints a fresh invite |
| open | every `GET` — the owner keeps reading and copying out what exists |
| open | `POST /api/interviews/{id}/end` — ending *is* the drain operation |
| open | `DELETE /api/interviews/{id}` — removes the owner's own draft or ended session; a live room answers 409 until it is ended. Cleanup takes state away rather than adding any |
| open | `POST /api/interviews/{id}/archive` and `/restore` — files the owner's board away or brings it back; only `archived_at` changes, so nothing ends, reopens or is created |
| open | participants approve/kick — join-request is already closed, so these only resolve requests that predate the flip, and the host must keep control of a live room until it ends |

`internal/domains/learning/credential` — one interview write that is **not** registered by
`internal/domains/career/interview`, and so is invisible to that package's route walk
(`internal/domains/learning/credential/api.go:111`):

| | Route |
|---|---|
| closed | `POST /api/interviews/{id}/attest` — mints a durable, signed, publicly verifiable credential out of interview evidence. That is a create, and a heavier one than `PATCH /api/interviews/{id}`, which is already closed. The owning flag is `interview`, not `run_attestation`, despite the name |
| open | every `/api/credentials` route as far as `interview` is concerned — self-issuance has its own switch, `credentials` ([its table](../../../platform/featureflags/README.md#learning-credentials)), and `CREDENTIAL_ISSUANCE_QUIESCED` still pauses it independently; revocation is the safety valve and must never be blocked; public verification stays open so proofs issued before a takedown remain checkable |

`internal/domains/career/calendly` — the invitee-facing half of the same product:

| | Route |
|---|---|
| closed | `POST /api/calendly/book/{token}/reserve` — new booking, mail, and an auto-created interview session |
| closed | `POST /api/calendly/manage/{t}/reschedule` — books a new slot |
| closed | `POST /api/calendly/event-types` — a new bookable link |
| closed | `PATCH /api/calendly/event-types/{id}` — *unless* the patch is pure de-escalation. The route itself carries no gate; the **shape** of the patch decides (`adminEventPatchIsDeEscalationOnly`, `internal/domains/career/calendly/admin_api.go:454`, called from `internal/domains/career/calendly/api.go:456` after the patch is assembled and after the empty-patch `400`) |
| open | every `GET` (owner lists, public link view, slots, `.ics`) — reads create nothing |
| open | `POST /api/calendly/manage/{t}/cancel` — the drain operation itself; an invitee holding a manage link must always be able to get out, for the same reason unsubscribe stays open during an outage |
| open | `PATCH /api/calendly/event-types/{id}` when the patch only sets `linkEnabled: false` and/or `status: "archived"` — taking a link off the air is what a freeze is for, and a kill switch that also disables the owner's unpublish button is a lockout, not a drain. A patch that **mixes** either of those with any other field closes, or `"linkEnabled": false` becomes a password that unlocks the rest; so does flipping either back on |
| open | `DELETE /api/calendly/event-types/{id}` and its `rotate-token` — both de-escalate |
| open | availability rules/overrides, `PATCH /api/calendly/bookings/{id}` — owner config and metadata; book nothing |

`internal/domains/career/calendly` again — the `/api/admin/scheduling/*` operator console
(`internal/domains/career/calendly/admin_api.go:99`). Leaving this open while the public half
is closed would just move the funnel one file over, so it drains on the same
flag, and the decision is per *action* rather than per route:

| | Route |
|---|---|
| closed | `POST /api/admin/scheduling/event-types` — a brand-new bookable link |
| closed | `PATCH /api/admin/scheduling/event-types/{id}` — only when the patch is not pure de-escalation (`adminEventPatchIsDeEscalationOnly`); a patch that mixes a de-escalation with any other field closes |
| closed | `PUT /api/admin/scheduling/availability` — republishes the whole week |
| closed | `POST /api/admin/scheduling/availability/overrides` — opens or reshapes a day |
| closed | `DELETE /api/admin/scheduling/availability/overrides/{id}` — the deleted override may have been the blackout holding a day shut; the route cannot tell which direction it moves without reading the row, so it fails closed |
| closed | `POST /api/admin/scheduling/bookings/{id}/actions` with `action: "reschedule"` — books a new slot, the same write the public manage route already refuses |
| open | every `GET` — an operator running a freeze needs to see what is on the calendar |
| open | `.../bookings/{id}/actions` with `cancel` (the drain operation itself), `complete` and `no_show` (terminal bookkeeping on a booking that already happened) |
| open | `PATCH .../event-types/{id}` when the patch only disables the link and/or archives the event type — taking a link **off** the air is what a freeze is for, and locking the operator out of it would be the worst possible failure |

An invalid action stays a `400`, not a `503`: the gate lives inside the action
switch, so release gating must not swallow input validation.

`internal/domains/collab/collab` — the realtime write capability:

| | Route |
|---|---|
| closed | `POST /api/collab/token` for an `interview:*` document — a collab token *is* the board write capability and this is the only place one is issued, so it stops being issued for host and guest alike (the check runs before `authorizeDocument`, which would otherwise short-circuit on ownership). It severs nothing: the relay verifies the JWT once, in `onAuthenticate` at socket open (`linear-services/hocuspocus/server.mjs`), so an established socket outlives its token. What it does cost a live peer is the ability to **reconnect** after a network drop, which is a new join by any honest reading |
| open | `POST /api/collab/authz` — the relay asks this only about connections it already holds, and maps `allowed:false` onto `connection.close(4403)`, so a release verdict here would eject every live participant mid-session — exactly what the open `/end` and approve/kick rows above promise cannot happen. Genuine revocations are unaffected and still answer `allowed:false`: ended session, disabled or rotated invite, locked canvas, kicked guest. A 5xx still means "unknown" and the relay fails open on it, so a database blip cannot eject anyone either |
| open | freeform room codes — those belong to rooms/games, not to `interview` |

The implementation rules these allow-lists depend on (no `if h.flags != nil`,
read the verdict on the request goroutine, and a wired gate proved at boot) are
in [the featureflags README](../../../platform/featureflags/README.md#handler-rules).

## The release tests

`internal/domains/career/interview` and `internal/domains/learning/credential`
each parse the route patterns out of their own `Register`'s AST;
`internal/domains/career/interview`'s `Register` mounts fifteen routes today — a
count the test pins against the parser, so a sixteenth cannot ship undecided and
a stale allow-list entry fails too. `internal/domains/learning/credential` exists
because that walk is blind to `POST /api/interviews/{id}/attest`, an interview
write its own package does not register.

## Why the tables exist

All of these shipped:

- **The `interview` kill switch did not kill.** The whole `internal/domains/career/calendly`
  package had no gate at all, so the public booking token — which *is* the
  credential — still reserved slots, sent mail, and auto-created interview
  sessions through the very repository write `POST /api/interviews` was
  refusing. `POST /api/collab/token` still minted board-write capability for
  `interview:*` documents, and `reopen` restarted sessions that `create` was
  refusing to make. Each was a route nobody had decided about.
  `internal/domains/career/interview`'s route-walking test closes that hole for the package
  where it was worst — no route can be registered there without a decision —
  and the allow-list comments on `interview`, `calendly` (both halves),
  `billing`, `collab` and `learning`'s memory-room surface write the decision
  down. Five gated packages still have neither, and so do `internal/domains/learning/learning`'s
  four other flags: that is the open half of this.
- **A drain that severed what it was draining.** Closing `POST /api/collab/authz`
  for `interview:*` documents looked like the same decision as closing the token
  mint, and was its opposite: the relay asks that route only about live
  connections and turns `allowed:false` into `connection.close(4403)`, so the
  refusal ejected every participant of every open board — while
  `internal/domains/career/interview`'s table three files away promised `/end` and approve/kick
  stayed open precisely so a host could wind a live room down. Two allow-lists
  for one flag agreed route-for-route on paper and contradicted each other in
  effect. `internal/domains/collab/collab/release_flags_test.go` now reads `internal/domains/career/interview`'s
  table so the pair cannot drift apart again.
- **The same kill switch missed a route in another package's URL space.**
  `POST /api/interviews/{id}/attest` is registered by `internal/domains/learning/credential`, so
  `internal/domains/career/interview`'s route walk — which parses its own `Register` — was
  structurally blind to it, and attestation kept minting signed, publicly
  verifiable credentials from interview evidence while six of the seven other
  interview writes refused. A per-package route table is only as wide as the
  package it parses, so `internal/domains/learning/credential` now carries its own. The scheduling
  *admin* console was the same shape one file over: it was manufacturing bookable
  links behind a closed kill switch until it drained too.
