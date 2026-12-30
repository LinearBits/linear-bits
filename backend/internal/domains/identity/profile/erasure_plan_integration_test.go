package profile

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"os"
	"regexp"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/privacy"
)

// The recorder tests in erasure_plan_test.go prove which statements the plan
// runs and in what order. They cannot prove that Postgres accepts them: a
// scrub that assigns NULL to a NOT NULL column, or '' to a unique one, fails
// only when a row matches. A plan that read correctly and passed every recorder
// test could therefore not erase anybody who had ever booked a slot, played a
// recorded match, sent a crash beacon or redeemed a comp — the transaction
// rolled back after Stripe and the Jobs service had already been told to forget
// them, and every retry failed the same way.
//
// These tests run the real plan, through the real self-service path, against the
// real schema. They need a disposable database and are skipped without one.

// erasureTestID keeps every fixture in one reserved range, so a cleanup can
// never reach a row some other test owns.
func erasureTestID(n int) string { return fmt.Sprintf("5a000000-0000-4000-8000-%012d", n) }

const (
	erasureEventTypeID = 9001
	erasureMatchID     = 9002
)

type erasureEnv struct {
	ctx  context.Context
	pool *pgxpool.Pool
	repo *Repository
}

func newErasureEnv(t *testing.T) *erasureEnv {
	t.Helper()
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := newServerPool(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	return &erasureEnv{ctx: ctx, pool: pool, repo: newOwnedRepository(t, pool)}
}

func (e *erasureEnv) exec(t *testing.T, sql string, args ...any) {
	t.Helper()
	if _, err := e.pool.Exec(e.ctx, sql, args...); err != nil {
		t.Fatalf("%v\n%s", err, sql)
	}
}

func (e *erasureEnv) scan(t *testing.T, sql string, args []any, dest ...any) {
	t.Helper()
	if err := e.pool.QueryRow(e.ctx, sql, args...).Scan(dest...); err != nil {
		t.Fatalf("%v\n%s", err, sql)
	}
}

// show renders a nullable column for a failure message.
func show(v *string) string {
	if v == nil {
		return "NULL"
	}
	return fmt.Sprintf("%q", *v)
}

// present reports whether an Optional table exists in this database.
func (e *erasureEnv) present(t *testing.T, table string) bool {
	t.Helper()
	var ok bool
	e.scan(t, `select to_regclass($1) is not null`, []any{table}, &ok)
	return ok
}

// Two people who are erased and one who must be left alone. Both leavers hold
// the same shape of data, so any value a scrub writes that is meant to be unique
// collides on the second one.
type erasureAccount struct {
	n     int
	id    string
	email string
	name  string
}

func erasureAccountN(n int) erasureAccount {
	return erasureAccount{
		n: n, id: erasureTestID(n),
		email: fmt.Sprintf("erasure-it-%d@example.test", n),
		name:  fmt.Sprintf("Erasure Person %d", n),
	}
}

// rowID and token name the rows an account owns. Both are derived from the
// account, so a cleanup can find a row after erasure has removed the profile
// link that would otherwise lead to it.
func (a erasureAccount) rowID(kind int) string    { return erasureTestID(a.n*100 + kind) }
func (a erasureAccount) token(kind string) string { return fmt.Sprintf("erasure-it-%s-%d", kind, a.n) }

// personalCode is the room code seedAccount gives the account.
func (a erasureAccount) personalCode() string { return fmt.Sprintf("ERS%03d", a.n) }

// yjsNames are the collaborative documents the account owns: a canvas keyed by
// its room code, an interview keyed by session id, and the personal room.
func (a erasureAccount) yjsNames() []string {
	return []string{a.token("canvas-room"), "interview:" + a.rowID(13), a.personalCode()}
}

// subject is a second profile that this account, acting as an operator,
// suspended; it owns the grant this account revoked.
func (a erasureAccount) subject() string { return erasureTestID(a.n + 10) }

func (a erasureAccount) sha(kind string) string {
	sum := sha256.Sum256([]byte(a.token(kind)))
	return hex.EncodeToString(sum[:])
}

// erasureRow addresses one seeded row by its own key.
type erasureRow struct{ table, keyColumn, key string }

// erasureCase is one place the plan has to scrub with hand-written SQL.
type erasureCase struct {
	name string
	// requires names an Optional table the case needs; without it the case is
	// skipped, exactly as the plan skips the statement.
	requires string
	// jobsPlanOnly marks a case that checks linear-job's hand-written SQL; a
	// binary without the plan erases those rows by the schema instead
	// (jobs_fallback_integration_test.go).
	jobsPlanOnly bool
	seed         func(e *erasureEnv, t *testing.T, a erasureAccount)
	rows         func(a erasureAccount) []erasureRow
	// check asserts what is left of a leaver's rows once erasure has run.
	check func(e *erasureEnv, t *testing.T, a erasureAccount)
}

func (e *erasureEnv) seedAccount(t *testing.T, a erasureAccount) {
	t.Helper()
	e.exec(t, `
insert into identity.users (id, email, username, display_name, is_anonymous)
values ($1, $2, $3, $4, false)
on conflict (id) do nothing`, a.id, a.email, fmt.Sprintf("erasure_it_%d", a.n), a.name)
	e.exec(t, `
insert into collab.collab_profiles (user_id, personal_room_code)
values ($1, $2)
on conflict (user_id) do update set personal_room_code = excluded.personal_room_code`, a.id, a.personalCode())
}

// seedCalendar creates the one calendar every account books a slot on. It is
// owned by the account that is not erased, because a booking belongs to the
// calendar's owner.
func (e *erasureEnv) seedCalendar(t *testing.T) {
	t.Helper()
	e.exec(t, `
insert into collab.calendly_event_types (id, owner_profile_id, public_token)
values ($1, $2, 'erasure-it-event')
on conflict (id) do nothing`, erasureTestID(erasureEventTypeID), erasureAccountN(3).id)
}

func (e *erasureEnv) seedMatch(t *testing.T) {
	t.Helper()
	e.exec(t, `insert into learn.matches (id, game_id) values ($1, 'erasure-it') on conflict (id) do nothing`,
		erasureTestID(erasureMatchID))
}

var erasureCases = []erasureCase{
	{
		name: "account AI spend tally",
		seed: func(e *erasureEnv, t *testing.T, a erasureAccount) {
			e.exec(t, `insert into platform.ai_account_spend_days (profile_id, spend_date, cost_cents)
values ($1, current_date, 3)`, a.id)
		},
		rows: func(a erasureAccount) []erasureRow {
			return []erasureRow{{"platform.ai_account_spend_days", "profile_id", a.id}}
		},
		check: func(e *erasureEnv, t *testing.T, a erasureAccount) {
			var exists bool
			e.scan(t, `select exists (select 1 from platform.ai_account_spend_days where profile_id=$1)`, []any{a.id}, &exists)
			if exists {
				t.Error("the account's AI spend tally survived erasure")
			}
		},
	},
	{
		name:     "apply identity retry timestamp",
		requires: "jobs.jobtrace_apply_identity_attempts",
		seed: func(e *erasureEnv, t *testing.T, a erasureAccount) {
			e.exec(t, `insert into jobs.jobtrace_apply_identity_attempts (profile_id, attempted_at)
values ($1, now())`, a.id)
		},
		rows: func(a erasureAccount) []erasureRow {
			return []erasureRow{{"jobs.jobtrace_apply_identity_attempts", "profile_id", a.id}}
		},
		check: func(e *erasureEnv, t *testing.T, a erasureAccount) {
			var exists bool
			e.scan(t, `select exists (select 1 from jobs.jobtrace_apply_identity_attempts where profile_id=$1)`, []any{a.id}, &exists)
			if exists {
				t.Error("the account's apply identity retry timestamp survived erasure")
			}
		},
	},
	{
		name: "calendly booking made on somebody else's calendar",
		seed: func(e *erasureEnv, t *testing.T, a erasureAccount) {
			e.seedCalendar(t)
			e.exec(t, `
insert into collab.appointments
  (id, booking_origin, status, event_type_id, owner_profile_id, booker_profile_id, appointment_start, appointment_end,
   invitee_name, invitee_email, invitee_phone, invitee_notes, manage_token)
values ($1, 'calendly', 'confirmed', $2, $3, $4, now() + make_interval(days => $5), now() + make_interval(days => $5, mins => 30),
        $6, $7, '+15125550100', 'please call me before the interview', $8)`,
				a.rowID(2), erasureTestID(erasureEventTypeID), erasureAccountN(3).id, a.id, a.n,
				a.name, a.email, a.token("manage"))
		},
		rows: func(a erasureAccount) []erasureRow {
			return []erasureRow{{"collab.appointments", "id", a.rowID(2)}}
		},
		check: func(e *erasureEnv, t *testing.T, a erasureAccount) {
			var booker *string
			var owner, name, email, phone, notes, token string
			e.scan(t, `
select booker_profile_id::text, owner_profile_id::text, invitee_name, invitee_email,
       invitee_phone, invitee_notes, manage_token
from collab.appointments where id = $1`, []any{a.rowID(2)},
				&booker, &owner, &name, &email, &phone, &notes, &token)
			if booker != nil || name != "" || email != "" || phone != "" || notes != "" {
				t.Errorf("invitee details survived: booker=%s name=%q email=%q phone=%q notes=%q",
					show(booker), name, email, phone, notes)
			}
			if token == "" || token == a.token("manage") {
				t.Errorf("the manage link still works, or the token was blanked: %q", token)
			}
			if owner != erasureAccountN(3).id {
				t.Errorf("the calendar owner's side of the booking changed: %q", owner)
			}
		},
	},
	{
		name: "recorded arcade match",
		seed: func(e *erasureEnv, t *testing.T, a erasureAccount) {
			e.seedMatch(t)
			e.exec(t, `
insert into learn.match_participants (id, match_id, profile_id, display_name, placement)
values ($1, $2, $3, $4, $5)`, a.rowID(3), erasureTestID(erasureMatchID), a.id, a.name, a.n)
		},
		rows: func(a erasureAccount) []erasureRow {
			return []erasureRow{{"learn.match_participants", "id", a.rowID(3)}}
		},
		check: func(e *erasureEnv, t *testing.T, a erasureAccount) {
			var profileID *string
			var name string
			e.scan(t, `select profile_id::text, display_name from learn.match_participants where id = $1`,
				[]any{a.rowID(3)}, &profileID, &name)
			if profileID != nil || name != "" {
				t.Errorf("the match still names the person: profile=%s display_name=%q", show(profileID), name)
			}
		},
	},
	{
		name: "client crash report",
		seed: func(e *erasureEnv, t *testing.T, a erasureAccount) {
			e.exec(t, `
insert into platform.client_error_reports (id, profile_id, fingerprint, client_ip, user_agent)
values ($1, $2, $3, '203.0.113.7', 'Mozilla/5.0 (erasure test)')`, a.rowID(4), a.id, a.token("fingerprint"))
		},
		rows: func(a erasureAccount) []erasureRow {
			return []erasureRow{{"platform.client_error_reports", "id", a.rowID(4)}}
		},
		check: func(e *erasureEnv, t *testing.T, a erasureAccount) {
			var profileID *string
			var ip, agent string
			e.scan(t, `select profile_id::text, client_ip, user_agent from platform.client_error_reports where id = $1`,
				[]any{a.rowID(4)}, &profileID, &ip, &agent)
			if profileID != nil || ip != "" || agent != "" {
				t.Errorf("the crash report still identifies the person: profile=%s ip=%q user_agent=%q",
					show(profileID), ip, agent)
			}
		},
	},
	{
		name: "redeemed comp invitation",
		seed: func(e *erasureEnv, t *testing.T, a erasureAccount) {
			e.exec(t, `
insert into platform.comp_invitations
  (id, email, duration, token_hash, note, expires_at, redeemed_at, redeemed_by_profile_id, granted_until)
values ($1, $2, 'month', $3, $4, now() + interval '30 days', now(), $5, now() + interval '30 days')`,
				a.rowID(5), a.email, a.token("comp"), "welcome aboard, "+a.name, a.id)
		},
		rows: func(a erasureAccount) []erasureRow {
			return []erasureRow{{"platform.comp_invitations", "id", a.rowID(5)}}
		},
		check: func(e *erasureEnv, t *testing.T, a erasureAccount) {
			var email, note string
			var tokenHash, redeemedBy *string
			e.scan(t, `
select email, note, token_hash, redeemed_by_profile_id::text
from platform.comp_invitations where id = $1`, []any{a.rowID(5)}, &email, &note, &tokenHash, &redeemedBy)
			if email != "" || note != "" || tokenHash != nil {
				t.Errorf("the invitation still carries the person: email=%q note=%q token_hash=%s",
					email, note, show(tokenHash))
			}
			// The grant is a financial record, so the link to the (now anonymous)
			// account stays.
			if redeemedBy == nil || *redeemedBy != a.id {
				t.Errorf("the financial record lost its account link: %s", show(redeemedBy))
			}
		},
	},
	{
		name:         "pre-cutover applicant vault",
		requires:     "jobs.jobtrace_applicant_profile",
		jobsPlanOnly: true,
		seed: func(e *erasureEnv, t *testing.T, a erasureAccount) {
			e.exec(t, `
insert into jobs.jobtrace_applicant_profile
  (profile_id, full_name, email, phone, location, address, linkedin_url, github_url,
   portfolio_url, gender, veteran_status, disability_status)
values ($1, $2, $3, '+15125550100', 'Austin, TX', '1 Main Street', 'https://linkedin.example/in/x',
        'https://github.example/x', 'https://portfolio.example/x', 'female', 'no', 'no')`,
				a.id, a.name, a.email)
		},
		rows: func(a erasureAccount) []erasureRow {
			return []erasureRow{{"jobs.jobtrace_applicant_profile", "profile_id", a.id}}
		},
		check: func(e *erasureEnv, t *testing.T, a erasureAccount) {
			var left string
			e.scan(t, `
select concat_ws('|', nullif(full_name, ''), nullif(email, ''), nullif(phone, ''), nullif(location, ''),
       nullif(address, ''), nullif(linkedin_url, ''), nullif(github_url, ''), nullif(portfolio_url, ''),
       nullif(gender, ''), nullif(veteran_status, ''), nullif(disability_status, ''))
from jobs.jobtrace_applicant_profile where profile_id = $1`, []any{a.id}, &left)
			if left != "" {
				t.Errorf("applicant vault columns survived: %s", left)
			}
		},
	},
	{
		name: "operator audit trail entry",
		seed: func(e *erasureEnv, t *testing.T, a erasureAccount) {
			e.exec(t, `
insert into platform.audit_logs (actor_profile_id, actor_email, actor_role, action, resource, record_id)
values ($1, $2, 'owner', 'erasure_it', 'erasure_it', $3)`, a.id, a.email, a.token("audit"))
			e.exec(t, `
insert into platform.audit_logs (actor_profile_id, actor_email, actor_role, action, resource, record_id, created_at)
values ($1, $2, 'owner', 'erasure_it', 'erasure_it', $3, now() - interval '3 years')`, a.id, a.email, a.token("audit"))
			e.exec(t, `select platform.archive_audit_logs(365, 100000)`)
		},
		rows: func(a erasureAccount) []erasureRow {
			return []erasureRow{
				{"platform.audit_logs", "record_id", a.token("audit")},
				{"platform.audit_logs_archive", "record_id", a.token("audit")},
			}
		},
		check: func(e *erasureEnv, t *testing.T, a erasureAccount) {
			for _, table := range []string{"platform.audit_logs", "platform.audit_logs_archive"} {
				var person, actor *string
				e.scan(t, `select actor_email, actor_profile_id::text from `+table+` where record_id = $1`,
					[]any{a.token("audit")}, &person, &actor)
				if person != nil {
					t.Errorf("%s still names the actor: %q", table, *person)
				}
				// The trail stays joinable; it now points at an anonymised row.
				if actor == nil || *actor != a.id {
					t.Errorf("%s lost its actor link: %s", table, show(actor))
				}
			}
		},
	},
	{
		name: "community comment and its moderation audit copy",
		seed: func(e *erasureEnv, t *testing.T, a erasureAccount) {
			e.exec(t, `
insert into learn.orbit_comments (id, entity_type, entity_id, profile_id, reaction, body)
values ($1, 'item', 'erasure-it', $2, 'locks-in', 'signed, ' || $3)`, a.rowID(60), a.id, a.name)
			comment := fmt.Sprintf(`{"id": %q, "profileId": %q, "authorEmail": %q, "authorName": %q, "body": "signed, %s"}`,
				a.rowID(60), a.id, a.email, a.name, a.name)
			e.exec(t, `
insert into platform.audit_logs (action, resource, record_id, before_json, after_json)
values ('community.comment_delete', 'orbit_comments', $1, $2::jsonb,
        jsonb_build_object('comment', $2::jsonb, 'reason', 'spam'))`, a.rowID(60), comment)
		},
		rows: func(a erasureAccount) []erasureRow {
			return []erasureRow{
				{"platform.audit_logs", "record_id", a.rowID(60)},
				{"learn.orbit_comments", "id", a.rowID(60)},
			}
		},
		check: func(e *erasureEnv, t *testing.T, a erasureAccount) {
			var body string
			var author *string
			e.scan(t, `select body, profile_id::text from learn.orbit_comments where id = $1`,
				[]any{a.rowID(60)}, &body, &author)
			if body != "[erased]" || author != nil {
				t.Errorf("the comment kept its words or author: body=%q author=%s", body, show(author))
			}
			var copied string
			var profileID *string
			e.scan(t, `
select concat_ws('|', before_json ->> 'authorEmail', before_json ->> 'authorName', before_json ->> 'body',
       after_json #>> '{comment,authorEmail}', after_json #>> '{comment,authorName}', after_json #>> '{comment,body}'),
       before_json ->> 'profileId'
from platform.audit_logs where record_id = $1`, []any{a.rowID(60)}, &copied, &profileID)
			if copied != "" {
				t.Errorf("the moderation audit row still carries the author's details: %s", copied)
			}
			if profileID == nil || *profileID != a.id {
				t.Errorf("the moderation audit row lost its author link: %s", show(profileID))
			}
		},
	},
	{
		name: "memory room annotation byline",
		seed: func(e *erasureEnv, t *testing.T, a erasureAccount) {
			e.exec(t, `
insert into learn.memory_room_annotations
  (id, item_id, room_id, asset_key, spec_grammar, updated_by_profile_id, updated_by_email)
values ($1, 'erasure-it', 'problem', $2, 'grammar', $3, $4)`, a.rowID(7), a.token("asset"), a.id, a.email)
		},
		rows: func(a erasureAccount) []erasureRow {
			return []erasureRow{{"learn.memory_room_annotations", "id", a.rowID(7)}}
		},
		check: func(e *erasureEnv, t *testing.T, a erasureAccount) {
			var profileID, email *string
			e.scan(t, `select updated_by_profile_id::text, updated_by_email from learn.memory_room_annotations where id = $1`,
				[]any{a.rowID(7)}, &profileID, &email)
			if profileID != nil || email != nil {
				t.Errorf("the annotation still carries its author: profile=%s email=%s", show(profileID), show(email))
			}
		},
	},
	{
		name: "scene image byline",
		seed: func(e *erasureEnv, t *testing.T, a erasureAccount) {
			e.exec(t, `
insert into learn.memory_scene_images
  (sha256, mime, width, height, byte_size, data, created_by_profile_id, created_by_email)
values ($1, 'image/png', 1, 1, 4, '\x89504e47'::bytea, $2, $3)`, a.sha("image"), a.id, a.email)
		},
		rows: func(a erasureAccount) []erasureRow {
			return []erasureRow{{"learn.memory_scene_images", "sha256", a.sha("image")}}
		},
		check: func(e *erasureEnv, t *testing.T, a erasureAccount) {
			var profileID, email *string
			e.scan(t, `select created_by_profile_id::text, created_by_email from learn.memory_scene_images where sha256 = $1`,
				[]any{a.sha("image")}, &profileID, &email)
			if profileID != nil || email != nil {
				t.Errorf("the image still carries its uploader: profile=%s email=%s", show(profileID), show(email))
			}
		},
	},
	{
		// Each overrides row is written by two operators, so the erased one has
		// to lose their own half without touching the other's.
		name: "Scene Book operator bylines",
		seed: func(e *erasureEnv, t *testing.T, a erasureAccount) {
			other := erasureAccountN(3)
			e.exec(t, `
insert into learn.memory_room_overrides (id, item_id, room_id, updated_by_profile_id, updated_by_email)
values ($1, $2, 'problem', $3, $4)`, a.rowID(11), a.token("room"), a.id, a.email)
			e.exec(t, `
insert into learn.memory_scene_display (topic_id, problem_id, scene_id, updated_by_profile_id, updated_by_email)
values ('erasure-it', $1, 'erasure-it-scene', $2, $3)`, a.token("display"), a.id, a.email)
			override := `
insert into learn.memory_scene_overrides
  (topic_id, problem_id, scene_id, source, title, trigger_text, story, motif_ids,
   created_by_profile_id, created_by_email, updated_by_profile_id, updated_by_email)
values ('erasure-it', $1, 'erasure-it-scene', 'embedded_override', 'Erasure test', 'trigger',
        'A story long enough to pass its length check.', array['motif'], $2, $3, $4, $5)`
			e.exec(t, override, a.token("created"), a.id, a.email, other.id, other.email)
			e.exec(t, override, a.token("updated"), other.id, other.email, a.id, a.email)
			e.exec(t, `
insert into learn.memory_scene_retirements (topic_id, problem_id, scene_id, retired_by_profile_id, retired_by_email)
values ('erasure-it', $1, 'erasure-it-scene', $2, $3)`, a.token("retired"), a.id, a.email)
		},
		rows: func(a erasureAccount) []erasureRow {
			return []erasureRow{
				{"learn.memory_room_overrides", "id", a.rowID(11)},
				{"learn.memory_scene_display", "problem_id", a.token("display")},
				{"learn.memory_scene_overrides", "problem_id", a.token("created")},
				{"learn.memory_scene_overrides", "problem_id", a.token("updated")},
				{"learn.memory_scene_retirements", "problem_id", a.token("retired")},
			}
		},
		check: func(e *erasureEnv, t *testing.T, a erasureAccount) {
			other := erasureAccountN(3)
			var profileID, email *string
			for _, single := range []struct{ what, query, key string }{
				{"room override", `select updated_by_profile_id::text, updated_by_email from learn.memory_room_overrides where id = $1`, a.rowID(11)},
				{"scene display", `select updated_by_profile_id::text, updated_by_email from learn.memory_scene_display where problem_id = $1`, a.token("display")},
				{"scene retirement", `select retired_by_profile_id::text, retired_by_email from learn.memory_scene_retirements where problem_id = $1`, a.token("retired")},
			} {
				e.scan(t, single.query, []any{single.key}, &profileID, &email)
				if profileID != nil || email != nil {
					t.Errorf("the %s still carries its operator: profile=%s email=%s", single.what, show(profileID), show(email))
				}
			}
			var createdBy, createdEmail, updatedBy, updatedEmail *string
			const both = `select created_by_profile_id::text, created_by_email, updated_by_profile_id::text, updated_by_email
from learn.memory_scene_overrides where problem_id = $1`
			e.scan(t, both, []any{a.token("created")}, &createdBy, &createdEmail, &updatedBy, &updatedEmail)
			if createdBy != nil || createdEmail != nil {
				t.Errorf("the override still names its author: profile=%s email=%s", show(createdBy), show(createdEmail))
			}
			if updatedBy == nil || *updatedBy != other.id || updatedEmail == nil || *updatedEmail != other.email {
				t.Errorf("erasing the author changed the editor's byline: profile=%s email=%s", show(updatedBy), show(updatedEmail))
			}
			e.scan(t, both, []any{a.token("updated")}, &createdBy, &createdEmail, &updatedBy, &updatedEmail)
			if updatedBy != nil || updatedEmail != nil {
				t.Errorf("the override still names its editor: profile=%s email=%s", show(updatedBy), show(updatedEmail))
			}
			if createdBy == nil || *createdBy != other.id || createdEmail == nil || *createdEmail != other.email {
				t.Errorf("erasing the editor changed the author's byline: profile=%s email=%s", show(createdBy), show(createdEmail))
			}
		},
	},
	{
		// yjs_documents is keyed by name with no foreign key, so nothing but the
		// plan connects a board body to the person who drew it.
		name: "collaborative room bodies",
		seed: func(e *erasureEnv, t *testing.T, a erasureAccount) {
			e.exec(t, `insert into collab.collab_boards (id, owner_profile_id, board_kind, room_code, room_code_minted, title) values ($1, $2, 'canvas', $3, true, 'Board')`,
				a.rowID(12), a.id, a.token("canvas-room"))
			// A legacy canvas names a room its client was in; that board is shared.
			e.exec(t, `insert into collab.collab_boards (id, owner_profile_id, board_kind, room_code, title) values ($1, $2, 'canvas', 'erasure-it-legacy-room', 'Legacy')`,
				a.rowID(14), a.id)
			e.exec(t, `
insert into collab.yjs_documents (name, data) values ('erasure-it-legacy-room', '\x0102'::bytea)
on conflict (name) do nothing`)
			e.exec(t, `insert into collab.interview_sessions (id, owner_profile_id, guest_token) values ($1, $2, $3)`,
				a.rowID(13), a.id, a.token("guest"))
			for _, name := range a.yjsNames() {
				e.exec(t, `insert into collab.yjs_documents (name, data) values ($1, '\x0102'::bytea)`, name)
			}
			e.exec(t, `
insert into collab.yjs_documents (name, data) values ('erasure-it-unrelated-room', '\x0102'::bytea)
on conflict (name) do nothing`)
		},
		rows: func(a erasureAccount) []erasureRow {
			rows := []erasureRow{
				{"collab.collab_boards", "id", a.rowID(12)},
				{"collab.collab_boards", "id", a.rowID(14)},
				{"collab.interview_sessions", "id", a.rowID(13)},
				{"collab.yjs_documents", "name", "erasure-it-unrelated-room"},
				{"collab.yjs_documents", "name", "erasure-it-legacy-room"},
			}
			for _, name := range a.yjsNames() {
				rows = append(rows, erasureRow{"collab.yjs_documents", "name", name})
			}
			return rows
		},
		check: func(e *erasureEnv, t *testing.T, a erasureAccount) {
			var bodies, canvases, sessions int
			e.scan(t, `select count(*) from collab.yjs_documents where name = any($1)`, []any{a.yjsNames()}, &bodies)
			e.scan(t, `select count(*) from collab.collab_boards where id = $1`, []any{a.rowID(12)}, &canvases)
			e.scan(t, `select count(*) from collab.interview_sessions where id = $1`, []any{a.rowID(13)}, &sessions)
			if bodies != 0 {
				t.Errorf("%d of the person's board bodies (canvas, interview, personal room) survived erasure", bodies)
			}
			if canvases != 0 || sessions != 0 {
				t.Errorf("canvases=%d interview sessions=%d survived erasure", canvases, sessions)
			}
			var unrelated int
			e.scan(t, `select count(*) from collab.yjs_documents where name = 'erasure-it-unrelated-room'`, nil, &unrelated)
			if unrelated != 1 {
				t.Errorf("erasure deleted a document that is nobody's: %d left", unrelated)
			}
			var legacy int
			e.scan(t, `select count(*) from collab.yjs_documents where name = 'erasure-it-legacy-room'`, nil, &legacy)
			if legacy != 1 {
				t.Errorf("erasure deleted the shared room a legacy canvas named: %d left", legacy)
			}
			// The code is a capability: knowing it is enough to join and write in
			// the owner's room, and the anonymised row used to keep it.
			var code *string
			e.scan(t, `select personal_room_code from collab.collab_profiles where user_id = $1`, []any{a.id}, &code)
			if code == nil || *code == a.personalCode() || !roomCodePattern.MatchString(*code) {
				t.Errorf("personal_room_code = %s, want a fresh code instead of %q", show(code), a.personalCode())
			}
		},
	},
	{
		// The report and its thread stay, because the bug is still real and the
		// conversation belongs to the operator who is answering it too.
		name: "support report and its thread",
		seed: func(e *erasureEnv, t *testing.T, a erasureAccount) {
			operator := erasureAccountN(3)
			e.exec(t, `
insert into platform.feedback_tickets
  (id, status, priority, reference, reporter_profile_id, kind, description, contact_email, allow_contact, client_ip, user_agent)
values ($1, 'new', 'normal', $2, $3, 'bug', 'the run button does nothing', $4, true, '203.0.113.9', 'Mozilla/5.0 (erasure test)')`,
				a.rowID(14), "ER-"+a.token("report"), a.id, a.email)
			e.exec(t, `
insert into platform.feedback_ticket_comments (id, ticket_id, author_role, author_profile_id, author_name, body)
values ($1, $2, 'reporter', $3, $4, 'still broken for me')`, a.rowID(15), a.rowID(14), a.id, a.name)
			e.exec(t, `
insert into platform.feedback_ticket_comments (id, ticket_id, author_role, author_profile_id, author_name, body)
values ($1, $2, 'operator', $3, $4, 'looking into it')`, a.rowID(16), a.rowID(14), operator.id, operator.name)
		},
		rows: func(a erasureAccount) []erasureRow {
			return []erasureRow{
				{"platform.feedback_ticket_comments", "id", a.rowID(15)},
				{"platform.feedback_ticket_comments", "id", a.rowID(16)},
				{"platform.feedback_tickets", "id", a.rowID(14)},
			}
		},
		check: func(e *erasureEnv, t *testing.T, a erasureAccount) {
			operator := erasureAccountN(3)
			var contact, ip, agent, message string
			var allow bool
			e.scan(t, `select contact_email, allow_contact, client_ip, user_agent, description from platform.feedback_tickets where id = $1`,
				[]any{a.rowID(14)}, &contact, &allow, &ip, &agent, &message)
			if contact != "" || allow || ip != "" || agent != "" {
				t.Errorf("the report still identifies the person: contact_email=%q allow_contact=%v client_ip=%q user_agent=%q",
					contact, allow, ip, agent)
			}
			if message == "" {
				t.Error("the report itself was emptied, it must survive")
			}
			var author *string
			var name string
			e.scan(t, `select author_profile_id::text, author_name from platform.feedback_ticket_comments where id = $1`,
				[]any{a.rowID(15)}, &author, &name)
			if author != nil || name != "" {
				t.Errorf("the person's own reply still names them: profile=%s author_name=%q", show(author), name)
			}
			e.scan(t, `select author_profile_id::text, author_name from platform.feedback_ticket_comments where id = $1`,
				[]any{a.rowID(16)}, &author, &name)
			if author == nil || *author != operator.id || name != operator.name {
				t.Errorf("another person's reply on the same report was changed: profile=%s author_name=%q", show(author), name)
			}
		},
	},
	{
		// Every case above erases the subject of the data. This is the other
		// direction: the erased person is the operator, and the row is someone
		// else's, which has to survive without pointing at them.
		name: "operator attribution on other people's rows",
		seed: func(e *erasureEnv, t *testing.T, a erasureAccount) {
			e.exec(t, `
insert into identity.users
  (id, email, username, display_name, is_anonymous, account_status, suspended_at, suspended_by_user_id)
values ($1, $2, $3, 'Subject', false, 'suspended', now(), $4)`,
				a.subject(), fmt.Sprintf("erasure-it-subject-%d@example.test", a.n), fmt.Sprintf("erasure_it_s%d", a.n),
				a.id)
			e.exec(t, `
insert into billing.grants (id, profile_id, source_kind, revoked_at, revocation_reason, revoked_by_profile_id)
values ($1, $2, 'admin', now(), 'erasure test', $3)`, a.rowID(17), a.subject(), a.id)
		},
		rows: func(a erasureAccount) []erasureRow {
			return []erasureRow{
				{"billing.grants", "id", a.rowID(17)},
				{"identity.users", "id", a.subject()},
			}
		},
		check: func(e *erasureEnv, t *testing.T, a erasureAccount) {
			var suspendedBy *string
			var status string
			e.scan(t, `select suspended_by_user_id::text, account_status from identity.users where id = $1`,
				[]any{a.subject()}, &suspendedBy, &status)
			if suspendedBy != nil || status != "suspended" {
				t.Errorf("subject: suspended_by_profile_id=%s account_status=%q, want the operator dropped and the suspension kept",
					show(suspendedBy), status)
			}
			var revokedBy, reason *string
			var revoked bool
			e.scan(t, `select revoked_by_profile_id::text, revocation_reason, revoked_at is not null from billing.grants where id = $1`,
				[]any{a.rowID(17)}, &revokedBy, &reason, &revoked)
			if revokedBy != nil || reason == nil || !revoked {
				t.Errorf("grant: revoked_by_profile_id=%s reason=%s revoked=%v, want the operator dropped and the revocation kept",
					show(revokedBy), show(reason), revoked)
			}
		},
	},
	{
		name:         "credit restoration audit note",
		requires:     "jobs.jobtrace_email_apply_resolution_audit",
		jobsPlanOnly: true,
		seed: func(e *erasureEnv, t *testing.T, a erasureAccount) {
			e.exec(t, `
insert into jobs.jobtrace_email_apply_resolution_audit
  (operation_id, application_id, profile_id, resolution, note)
values ($1, $2, $3, 'confirmed_sent', $4)`, a.rowID(9), a.rowID(10), a.id, "restored for "+a.name)
		},
		rows: func(a erasureAccount) []erasureRow {
			return []erasureRow{{"jobs.jobtrace_email_apply_resolution_audit", "operation_id", a.rowID(9)}}
		},
		check: func(e *erasureEnv, t *testing.T, a erasureAccount) {
			var note, profileID string
			e.scan(t, `
select note, profile_id::text from jobs.jobtrace_email_apply_resolution_audit where operation_id = $1`,
				[]any{a.rowID(9)}, &note, &profileID)
			if note != "" || profileID != a.id {
				t.Errorf("credit audit note=%q profile=%q, want the note cleared and the record kept", note, profileID)
			}
		},
	},
	{
		// A private extension clip that dedupe made the canonical parent of three
		// public postings. Erasing the clip must leave exactly one of them
		// canonical (active and visible first, then source priority), hang the
		// other two beneath it, and move the clip's source sightings onto it,
		// rather than surfacing three canonical duplicates or dropping the
		// sightings with the clip.
		name:         "private clip parenting public postings",
		requires:     "jobs.jobtrace_jobs",
		jobsPlanOnly: true,
		seed: func(e *erasureEnv, t *testing.T, a erasureAccount) {
			e.exec(t, `
insert into jobs.jobtrace_companies (id, name, slug, ats_provider, board_token)
values ($1, $2, $3, 'manual', $3)`, a.rowID(40), a.name+" Co", a.token("company"))
			e.exec(t, `
insert into jobs.jobtrace_jobs (id, company_id, external_id, title, owner_profile_id, is_canonical)
values ($1, $2, 'clip', 'Clipped role', $3, true)`, a.rowID(41), a.rowID(40), a.id)
			for _, child := range []struct {
				kind     int
				status   string
				priority int
				seenAgo  int
			}{
				{42, "active", 60, 1},
				{43, "active", 90, 2}, // the winner: active and visible, highest priority
				{44, "gone", 100, 0},  // highest priority, but no longer active
			} {
				e.exec(t, `
insert into jobs.jobtrace_jobs
  (id, company_id, external_id, title, status, source_priority, last_seen_at, canonical_job_id, is_canonical)
values ($1, $2, $3, 'Public role', $4, $5, now() - make_interval(days => $6), $7, false)`,
					a.rowID(child.kind), a.rowID(40), fmt.Sprintf("public-%d", child.kind),
					child.status, child.priority, child.seenAgo, a.rowID(41))
			}
			e.exec(t, `
insert into jobs.jobtrace_job_sources (canonical_job_id, source_job_id, source)
select $1::uuid, j.id, 'manual' from jobs.jobtrace_jobs j where j.id in ($1, $2, $3, $4)`,
				a.rowID(41), a.rowID(42), a.rowID(43), a.rowID(44))
		},
		rows: func(a erasureAccount) []erasureRow {
			return []erasureRow{
				{"jobs.jobtrace_jobs", "id", a.rowID(42)},
				{"jobs.jobtrace_jobs", "id", a.rowID(43)},
				{"jobs.jobtrace_jobs", "id", a.rowID(44)},
				{"jobs.jobtrace_jobs", "id", a.rowID(41)},
				{"jobs.jobtrace_companies", "id", a.rowID(40)},
			}
		},
		check: func(e *erasureEnv, t *testing.T, a erasureAccount) {
			var clips int
			e.scan(t, `select count(*) from jobs.jobtrace_jobs where owner_profile_id = $1 or id = $2`,
				[]any{a.id, a.rowID(41)}, &clips)
			if clips != 0 {
				t.Errorf("the private clip survived erasure (%d rows)", clips)
			}
			winner := a.rowID(43)
			var canonical int
			var winnerCanonical bool
			e.scan(t, `
select count(*) filter (where is_canonical),
       coalesce(bool_or(id = $4 and is_canonical and canonical_job_id is null), false)
from jobs.jobtrace_jobs where id in ($1, $2, $3)`,
				[]any{a.rowID(42), a.rowID(43), a.rowID(44), winner}, &canonical, &winnerCanonical)
			if canonical != 1 || !winnerCanonical {
				t.Errorf("canonical public postings = %d (winner canonical=%v), want exactly the "+
					"active, highest-priority one", canonical, winnerCanonical)
			}
			var parented int
			e.scan(t, `
select count(*) from jobs.jobtrace_jobs
where id in ($1, $2) and canonical_job_id = $3 and not is_canonical`,
				[]any{a.rowID(42), a.rowID(44), winner}, &parented)
			if parented != 2 {
				t.Errorf("%d of the other two postings hang beneath the winner, want 2", parented)
			}
			var sightings int
			e.scan(t, `
select count(*) from jobs.jobtrace_job_sources
where canonical_job_id = $1 and source_job_id in ($2, $3, $4)`,
				[]any{winner, a.rowID(42), a.rowID(43), a.rowID(44)}, &sightings)
			if sightings != 3 {
				t.Errorf("%d of the clip's three public sightings moved to the winner, want 3", sightings)
			}
		},
	},
}

// cleanup removes every fixture. The foreign keys involved are ON DELETE SET
// NULL, so dropping a profile would leave its rows behind for the next run.
func (e *erasureEnv) cleanup(accounts []erasureAccount, cases []erasureCase) {
	for _, c := range cases {
		for _, a := range accounts {
			for _, r := range c.rows(a) {
				_, _ = e.pool.Exec(e.ctx, fmt.Sprintf(`delete from %s where %s = $1`, r.table, r.keyColumn), r.key)
			}
		}
	}
	_, _ = e.pool.Exec(e.ctx, `delete from collab.calendly_event_types where id = $1`, erasureTestID(erasureEventTypeID))
	_, _ = e.pool.Exec(e.ctx, `delete from learn.matches where id = $1`, erasureTestID(erasureMatchID))
	for _, a := range accounts {
		_, _ = e.pool.Exec(e.ctx, `delete from collab.collab_profiles where user_id = $1`, a.id)
		_, _ = e.pool.Exec(e.ctx, `delete from identity.users where id = $1`, a.id)
	}
}

func (e *erasureEnv) snapshot(t *testing.T, rows []erasureRow) string {
	t.Helper()
	var out strings.Builder
	for _, r := range rows {
		var doc string
		e.scan(t, fmt.Sprintf(`select coalesce((select to_jsonb(r)::text from %s r where r.%s = $1), 'missing')`,
			r.table, r.keyColumn), []any{r.key}, &doc)
		fmt.Fprintf(&out, "%s %s = %s\n", r.table, r.key, doc)
	}
	return out.String()
}

// runErasureCases seeds the cases for both leavers and the bystander, erases the
// leavers through AnonymizeProfile, and checks what is left.
func runErasureCases(t *testing.T, e *erasureEnv, cases []erasureCase) {
	t.Helper()
	leavers := []erasureAccount{erasureAccountN(1), erasureAccountN(2)}
	bystander := erasureAccountN(3)
	accounts := append(append([]erasureAccount{}, leavers...), bystander)

	e.cleanup(accounts, erasureCases)
	t.Cleanup(func() { e.cleanup(accounts, erasureCases) })
	// The plan skips an Optional table that is absent; so does the test.
	var active []erasureCase
	for _, c := range cases {
		if c.jobsPlanOnly && registeredJobsPlan() == nil {
			continue
		}
		if c.requires == "" || e.present(t, c.requires) {
			active = append(active, c)
		}
	}
	if len(active) == 0 {
		t.Skip("the tables these cases need are not present in this database")
	}
	cases = active
	// Every profile first: a calendar is owned by one account and booked by all.
	for _, a := range accounts {
		e.seedAccount(t, a)
	}
	for _, a := range accounts {
		for _, c := range cases {
			c.seed(e, t, a)
		}
	}
	var untouched []erasureRow
	for _, c := range cases {
		untouched = append(untouched, c.rows(bystander)...)
	}
	before := e.snapshot(t, untouched)

	for _, a := range leavers {
		// Twice: a second erasure of the same account is documented as a no-op,
		// and it must not trip over what the first one wrote.
		for attempt := 1; attempt <= 2; attempt++ {
			found, err := e.repo.AnonymizeProfile(e.ctx, a.id)
			if err != nil || !found {
				t.Fatalf("erasing %s (attempt %d): found=%v err=%v", a.name, attempt, found, err)
			}
		}
	}
	for _, a := range leavers {
		for _, c := range cases {
			c.check(e, t, a)
		}
	}
	if after := e.snapshot(t, untouched); after != before {
		t.Errorf("erasing two accounts changed a third account's rows\nbefore:\n%s\nafter:\n%s", before, after)
	}
}

func TestAnonymizeProfileScrubsEveryHandWrittenStatementAgainstTheRealSchema(t *testing.T) {
	e := newErasureEnv(t)
	for _, c := range erasureCases {
		t.Run(c.name, func(t *testing.T) { runErasureCases(t, e, []erasureCase{c}) })
	}
}

// Everything at once on the same accounts: the shape of a real person who has
// done all of it, and the one run that would catch two scrubs interfering.
func TestAnonymizeProfileErasesOnePopulatedAccountCompletely(t *testing.T) {
	e := newErasureEnv(t)
	runErasureCases(t, e, erasureCases)
}

// The migration scan in erasure_plan_test.go reads the SQL text, so it can only
// find the forms of foreign key it knows how to parse. The catalogue of the
// migrated database has no such blind spot: every foreign key that points at
// identity.users is a place a profile id is stored, whichever way a migration
// declared it, and the plan has to say what happens to each.
func TestEveryProfileForeignKeyInTheCatalogIsClassified(t *testing.T) {
	e := newErasureEnv(t)
	rows, err := e.pool.Query(e.ctx, `
select n.nspname || '.' || cl.relname, a.attname
from pg_constraint c
join pg_class cl on cl.oid = c.conrelid
join pg_namespace n on n.oid = cl.relnamespace
join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
where c.contype = 'f' and c.confrelid = 'identity.users'::regclass
order by 1, 2`)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	classified := e.classifiedColumns(t)
	found := 0
	for rows.Next() {
		var table, column string
		if err := rows.Scan(&table, &column); err != nil {
			t.Fatal(err)
		}
		found++
		if !classified[tableColumn{table, column}] {
			t.Errorf("%s.%s references identity.users and has no erasure rule; add it to erasureRules", table, column)
		}
	}
	if err := rows.Err(); err != nil {
		t.Fatal(err)
	}
	if found < 15 {
		t.Fatalf("only %d foreign keys point at identity.users; the query is broken, not the schema", found)
	}
}

// A scrub that assigns NULL must name a nullable column, or it fails the moment
// a row matches. The default statement for an privacy.ErasureScrub rule is exactly that
// assignment, and so is every `column = null` in the hand-written ones. This
// reads the real catalog, so it holds for rows nobody has thought to seed.
func TestErasureNullAssignmentsTargetNullableColumns(t *testing.T) {
	e := newErasureEnv(t)
	for _, rule := range e.plannedErasureRules(t) {
		if rule.Action != privacy.ErasureScrub {
			continue
		}
		columns := nullAssignments(rule.Statement())
		if len(columns) == 0 {
			continue
		}
		if rule.Optional && !e.present(t, rule.Table) {
			continue
		}
		schema, table, _ := strings.Cut(rule.Table, ".")
		for _, column := range columns {
			var nullable string
			err := e.pool.QueryRow(e.ctx, `
select is_nullable from information_schema.columns
where table_schema = $1 and table_name = $2 and column_name = $3`, schema, table, column).Scan(&nullable)
			switch {
			case database.IsNoRows(err):
				t.Errorf("%s: the plan assigns NULL to %s, which does not exist", rule.Table, column)
			case err != nil:
				t.Fatal(err)
			case nullable != "YES":
				t.Errorf("%s: the plan assigns NULL to %s, which is NOT NULL, so erasing anyone with a matching row aborts",
					rule.Table, column)
			}
		}
	}
}

// plannedErasureRules is the plan this database erases with: every domain's
// rules and the Jobs plan, or the schema fallback when the binary has no plan.
func (e *erasureEnv) plannedErasureRules(t *testing.T) []privacy.ErasureRule {
	t.Helper()
	rules, err := testPrivacyPlan(t).ErasureRules(e.ctx, e.pool)
	if err != nil {
		t.Fatal(err)
	}
	return rules
}

func (e *erasureEnv) classifiedColumns(t *testing.T) map[tableColumn]bool {
	t.Helper()
	out := map[tableColumn]bool{}
	for _, rule := range e.plannedErasureRules(t) {
		out[tableColumn{strings.ToLower(rule.Table), strings.ToLower(rule.Column)}] = true
	}
	return out
}

// roomCodePattern is what database.NewPersonalRoomCode mints.
var roomCodePattern = regexp.MustCompile(`^[A-HJ-NP-Z2-9]{12}$`)

var setClausePattern = regexp.MustCompile(`(?is)^\s*update\s+\S+\s+set\b(.*?)\bwhere\b`)

// nullAssignments lists the columns an UPDATE sets to NULL.
func nullAssignments(stmt string) []string {
	match := setClausePattern.FindStringSubmatch(stmt)
	if match == nil {
		return nil
	}
	var out []string
	for _, assignment := range splitTopLevel(match[1]) {
		name, value, ok := strings.Cut(assignment, "=")
		if ok && strings.EqualFold(strings.TrimSpace(value), "null") {
			out = append(out, strings.ToLower(strings.TrimSpace(name)))
		}
	}
	return out
}
