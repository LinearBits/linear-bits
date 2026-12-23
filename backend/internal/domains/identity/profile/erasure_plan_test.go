package profile

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"regexp"
	"sort"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/db"
	"github.com/LinearBits/linear-bits/internal/platform/privacy"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// These tests are the reason the erasure plan exists. The two hand-maintained
// DELETE lists it replaced covered nine and twenty-four tables out of the
// hundred-odd that hold a profile id, and nothing anywhere would have gone red
// when a migration added the hundred-and-first. The check below reads the
// migrations and fails when a profile reference has no classification, so
// forgetting is no longer possible — the build stops instead.

type erasureRecorder struct {
	statements []string
	args       []any
	failOn     int
	// present is what to_regclass reports for the Optional tables.
	present []string
	// catalog is what the linear_job schema holds, for the fallback a binary
	// without a Jobs plan reads.
	catalog stubCatalog
}

// stubCatalog is what the schema fallback's catalog read returns.
type stubCatalog struct {
	refTables, refColumns, refActions []string
	unlinkedTables, unlinkedColumns   []string
	edgeChildren, edgeParents         []string
}

func (e *erasureRecorder) Exec(_ context.Context, sql string, args ...any) (pgconn.CommandTag, error) {
	e.statements = append(e.statements, sql)
	e.args = append(e.args, args...)
	if e.failOn == len(e.statements) {
		return pgconn.CommandTag{}, errors.New("boom")
	}
	return pgconn.CommandTag{}, nil
}

func (e *erasureRecorder) QueryRow(_ context.Context, _ string, _ ...any) pgx.Row {
	return stubRow{present: e.present, catalog: e.catalog}
}

type stubRow struct {
	present []string
	catalog stubCatalog
}

func (r stubRow) Scan(dest ...any) error {
	if len(dest) == 7 {
		c := r.catalog
		for i, values := range [][]string{c.refTables, c.refColumns, c.refActions,
			c.unlinkedTables, c.unlinkedColumns, c.edgeChildren, c.edgeParents} {
			target, ok := dest[i].(*[]string)
			if !ok {
				return errors.New("unexpected catalog scan target")
			}
			*target = values
		}
		return nil
	}
	if len(dest) != 1 {
		return errors.New("unexpected scan arity")
	}
	target, ok := dest[0].(*[]string)
	if !ok {
		return errors.New("unexpected scan target")
	}
	*target = r.present
	return nil
}

// ---------------------------------------------------------------- coverage

var (
	// A profiles reference declared inline in a create-table body.
	profileRefPattern = regexp.MustCompile(
		`(?im)^\s*([a-z_0-9]+)\s+[^,\n]*?references\s+public\.profiles\b`)
	createTablePattern = regexp.MustCompile(
		`(?is)create table (?:if not exists )?([a-z_]+\.[a-z_0-9]+)\s*\((.*?)\n\);`)
	dropTablePattern = regexp.MustCompile(
		`(?i)drop table (?:if exists )?([a-z_]+\.[a-z_0-9]+)`)
	setSchemaPattern = regexp.MustCompile(
		`(?i)alter table ([a-z_]+\.[a-z_0-9]+)\s+set schema ([a-z_]+)`)
	// A profiles reference added to an existing table. The create-table scan
	// cannot see these, which is how billing.grants.revoked_by_profile_id and
	// profiles.suspended_by_profile_id shipped with no classification while the
	// guard stayed green.
	alterTablePattern = regexp.MustCompile(
		`(?is)\balter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?([a-z_]+\.[a-z_0-9]+)\s+(.*?);`)
	addColumnPattern = regexp.MustCompile(
		`(?is)^\s*add\s+column\s+(?:if\s+not\s+exists\s+)?([a-z_0-9]+)\s+(.*)$`)
	addForeignKeyPattern = regexp.MustCompile(
		`(?is)^\s*add\s+(?:constraint\s+[a-z_0-9]+\s+)?foreign\s+key\s*\(([^)]*)\)\s*references\s+(?:public\.)?profiles\b`)
	referencesProfilesPattern = regexp.MustCompile(`(?is)\breferences\s+(?:public\.)?profiles\b`)
	sqlLineCommentPattern     = regexp.MustCompile(`(?m)--[^\n]*`)
	// A column that names a profile but declares no foreign key. This is the
	// class that hid public.voice_profiles.owner_key from every previous
	// erasure list: it holds the profile id as text, so no FK sweep could see
	// it, and both paths walked straight past somebody's voice recording.
	ownerishColumnPattern = regexp.MustCompile(
		`(?im)^\s*([a-z_0-9]*profile_id|owner_key)\s+(uuid|text)\b([^,\n]*)`)
)

type tableColumn struct{ table, column string }

// alterProfileRefs lists the columns that ALTER TABLE statements in one
// migration point at public.profiles: ADD COLUMN ... REFERENCES, wherever the
// REFERENCES clause falls in the definition, and ADD [CONSTRAINT x] FOREIGN KEY.
func alterProfileRefs(src string) []tableColumn {
	src = sqlLineCommentPattern.ReplaceAllString(src, "")
	var out []tableColumn
	for _, stmt := range alterTablePattern.FindAllStringSubmatch(src, -1) {
		table := strings.ToLower(stmt[1])
		for _, action := range splitTopLevel(stmt[2]) {
			if add := addColumnPattern.FindStringSubmatch(action); add != nil {
				if referencesProfilesPattern.MatchString(add[2]) {
					out = append(out, tableColumn{table, strings.ToLower(add[1])})
				}
				continue
			}
			if fk := addForeignKeyPattern.FindStringSubmatch(action); fk != nil {
				for _, column := range strings.Split(fk[1], ",") {
					out = append(out, tableColumn{table, strings.ToLower(strings.TrimSpace(column))})
				}
			}
		}
	}
	return out
}

// splitTopLevel splits on commas that are neither quoted nor inside brackets.
func splitTopLevel(s string) []string {
	var parts []string
	depth, start, quoted := 0, 0, false
	for i, r := range s {
		switch {
		case r == '\'':
			quoted = !quoted
		case quoted:
		case r == '(':
			depth++
		case r == ')':
			depth--
		case r == ',' && depth == 0:
			parts = append(parts, s[start:i])
			start = i + 1
		}
	}
	return append(parts, s[start:])
}

// unreferencedProfileColumns are the profile-owning columns that carry no
// foreign key to public.profiles. Each needs a rule exactly like an FK column
// does; they are listed here because no schema sweep can derive them.
var unreferencedProfileColumns = map[tableColumn]string{
	{"public.admin_product_update_campaigns", "cursor_profile_id"}: "Campaign delivery cursor can contain a profile id without a foreign key.",
	{"public.youtube_studio_preferences", "profile_id"}:            "Per-admin preferences and API key use a text profile id without a foreign key.",
	{"public.voice_profiles", "owner_key"}:                         "Profile id stored as text. Points at the voice sample on disk.",
	{"public.voice_jobs", "owner_key"}:                             "Profile id stored as text.",
	{"public.voice_jobs", "profile_id"}:                            "References voice_profiles(id), not public.profiles(id).",
	{"public.learning_skill_evidence", "profile_id"}: "Projection off problem_attempts; " +
		"denormalised profile_id with no FK of its own.",
	{"public.problem_canvas_versions", "profile_id"}: "References the owned canvas through a composite foreign key.",
	{"linear_job.jobtrace_applicant_profile", "profile_id"}: "Pre-cutover copy of the " +
		"applicant vault; the live table lives in the linear-pad-jobs database.",
	{"linear_job.jobtrace_email_apply_resolution_audit", "profile_id"}: "Append-only " +
		"credit-restoration audit; profile_id is not null and carries no FK.",
	{"linear_job.jobtrace_ai_apply_screenshot_objects", "profile_id"}: "AI Apply screenshot ownership is recorded without a profile FK.",
	{"linear_job.jobtrace_device_notes", "profile_id"}:                "Per-device notes use the Jobs profile ID without a profile FK.",
	{"linear_job.jobtrace_extension_pairing_codes", "profile_id"}:     "Extension pairing codes identify their owner without a profile FK.",
	{"linear_job.jobtrace_job_reports", "profile_id"}:                 "Listing reports identify the submitter without a profile FK.",
	{"public.yjs_documents", "name"}: "Board bodies, keyed by the room code of a " +
		"collab board, 'interview:' + a session id, or a personal room code. Nothing " +
		"references them, so only the plan connects one to the person who drew it.",
	{"public.profiles", "personal_room_code"}: "The code that names a person's " +
		"personal Yjs room; knowing it is enough to join and write there.",
	{"crm_ops.calendly_booking_outbox", "booking_id"}: "Notification payloads " +
		"copy the booker's contact details; only the appointment names the booker.",
	{"kernel.audit_logs", "before_json"}: "Community moderation rows copy the " +
		"comment, its author's profileId, address and name included, into the JSON.",
	{"kernel.audit_logs_archive", "before_json"}: "The same rows once archived.",
	{"kernel.audit_logs_archive", "actor_profile_id"}: "Has a foreign key, but its " +
		"migration names no schema, so the sweep of the migrations cannot place it.",
}

func schemaProfileColumns(t *testing.T) (refs map[tableColumn]bool, ownerish map[tableColumn]bool) {
	t.Helper()
	entries, err := fs.ReadDir(db.Migrations, "migrations")
	if err != nil {
		t.Fatalf("read migrations: %v", err)
	}
	refs = map[tableColumn]bool{}
	ownerish = map[tableColumn]bool{}
	dropped := map[string]bool{}
	for _, entry := range entries {
		body, err := fs.ReadFile(db.Migrations, "migrations/"+entry.Name())
		if err != nil {
			t.Fatalf("read %s: %v", entry.Name(), err)
		}
		src := string(body)
		for _, drop := range dropTablePattern.FindAllStringSubmatch(src, -1) {
			dropped[strings.ToLower(drop[1])] = true
		}
		for _, table := range createTablePattern.FindAllStringSubmatch(src, -1) {
			name, columns := strings.ToLower(table[1]), table[2]
			for _, ref := range profileRefPattern.FindAllStringSubmatch(columns, -1) {
				refs[tableColumn{name, strings.ToLower(ref[1])}] = true
			}
			for _, own := range ownerishColumnPattern.FindAllStringSubmatch(columns, -1) {
				if strings.Contains(strings.ToLower(own[3]), "references") {
					continue
				}
				ownerish[tableColumn{name, strings.ToLower(own[1])}] = true
			}
		}
		for _, ref := range alterProfileRefs(src) {
			refs[ref] = true
		}
		for _, move := range setSchemaPattern.FindAllStringSubmatch(src, -1) {
			oldTable := strings.ToLower(move[1])
			parts := strings.SplitN(oldTable, ".", 2)
			newTable := strings.ToLower(move[2]) + "." + parts[1]
			for key := range refs {
				if key.table == oldTable {
					delete(refs, key)
					refs[tableColumn{newTable, key.column}] = true
				}
			}
			for key := range ownerish {
				if key.table == oldTable {
					delete(ownerish, key)
					ownerish[tableColumn{newTable, key.column}] = true
				}
			}
		}
	}
	// A table that was dropped cannot hold anything.
	for key := range refs {
		if dropped[key.table] {
			delete(refs, key)
		}
	}
	for key := range ownerish {
		if dropped[key.table] {
			delete(ownerish, key)
		}
	}
	return refs, ownerish
}

func classifiedColumns(t *testing.T) map[tableColumn]bool {
	t.Helper()
	out := map[tableColumn]bool{}
	for _, rule := range plannedErasureRulesForTest(t) {
		out[tableColumn{strings.ToLower(rule.Table), strings.ToLower(rule.Column)}] = true
	}
	return out
}

// The create-table scan sees only columns declared in a create-table body. A
// reference added afterwards has to be found in the ALTER TABLE that adds it,
// whichever way it is written: the two real cases below are migrations 172 and
// 173, and the guard let both through unclassified.
func TestAlterProfileRefsFindsEveryWayToAddAProfileReference(t *testing.T) {
	t.Parallel()
	tests := []struct {
		name string
		sql  string
		want []tableColumn
	}{
		{"references on the line after the column (migration 172)", `
alter table billing.grants
  add column if not exists revocation_reason text,
  add column if not exists revoked_by_profile_id uuid
    references public.profiles (id) on delete set null;

create index if not exists grants_admin_history_idx on billing.grants (created_at desc);`,
			[]tableColumn{{"billing.grants", "revoked_by_profile_id"}}},
		{"upper case, several columns, one reference (migration 173)", `
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS account_status TEXT NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS suspended_by_profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;`,
			[]tableColumn{{"public.profiles", "suspended_by_profile_id"}}},
		{"named foreign key over two columns", `
alter table public.things
  add constraint things_people_fk foreign key (author_id, editor_id) references public.profiles (id);`,
			[]tableColumn{{"public.things", "author_id"}, {"public.things", "editor_id"}}},
		{"unnamed foreign key, if exists and only", `
alter table if exists only public.things add foreign key (owner_id) references profiles(id);`,
			[]tableColumn{{"public.things", "owner_id"}}},
		{"a definition with a comma inside brackets", `
alter table public.things
  add column weight numeric(10,2) check (weight in (1,2)),
  add column reviewer_id uuid references public.profiles (id);`,
			[]tableColumn{{"public.things", "reviewer_id"}}},
		{"other tables, other actions and comments are not profile references", `
-- alter table public.things add column ghost_id uuid references public.profiles (id);
alter table public.things add column team_id uuid references public.teams (id);
alter table public.things add column archive_id uuid references public.profiles_archive (id);
alter table public.things drop column old_id;
alter table public.things set schema billing;`,
			nil},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			got := alterProfileRefs(tc.sql)
			if len(got) != len(tc.want) {
				t.Fatalf("alterProfileRefs = %v, want %v", got, tc.want)
			}
			for i := range got {
				if got[i] != tc.want[i] {
					t.Fatalf("alterProfileRefs = %v, want %v", got, tc.want)
				}
			}
		})
	}
}

// If this fails, a migration added somewhere to keep a profile id and nobody
// said what erasure should do with it. Add a rule to erasureRules — delete if
// the row is that person's, scrub if it outlives them, retain with a reason if
// it is somebody else's record.
func TestEveryProfileReferenceIsClassified(t *testing.T) {
	t.Parallel()
	refs, _ := schemaProfileColumns(t)
	if len(refs) < 100 {
		t.Fatalf("only found %d profiles references in the migrations; the scan is broken, "+
			"not the schema", len(refs))
	}
	classified := classifiedColumns(t)
	var missing []string
	for key := range refs {
		if !classified[key] && !jobsSchemaCovers(key, true) && !erpCovers(key) {
			missing = append(missing, key.table+"."+key.column)
		}
	}
	sort.Strings(missing)
	if len(missing) > 0 {
		t.Errorf("%d profile reference(s) have no erasure classification:\n  %s\n\n"+
			"Add each to its domain's erasure_<domain>.go.",
			len(missing), strings.Join(missing, "\n  "))
	}
}

// The mirror of the check above: a rule naming a table or column that no longer
// exists is a statement that will fail at erasure time, on the one code path
// nobody exercises until somebody asks to be forgotten.
func TestEveryRuleMatchesTheSchema(t *testing.T) {
	t.Parallel()
	refs, _ := schemaProfileColumns(t)
	var unknown []string
	for _, rule := range plannedErasureRulesForTest(t) {
		key := tableColumn{strings.ToLower(rule.Table), strings.ToLower(rule.Column)}
		if refs[key] {
			continue
		}
		if _, ok := unreferencedProfileColumns[key]; ok {
			continue
		}
		unknown = append(unknown, key.table+"."+key.column)
	}
	sort.Strings(unknown)
	if len(unknown) > 0 {
		t.Errorf("erasure rule(s) name a column the schema does not have:\n  %s",
			strings.Join(unknown, "\n  "))
	}
}

// The voice-recording hole: a column that holds a profile id without declaring a
// foreign key is invisible to the sweep above, so it has to be enumerated by
// hand. This fails when a migration adds another one.
func TestProfileColumnsWithoutForeignKeysAreEnumerated(t *testing.T) {
	t.Parallel()
	refs, ownerish := schemaProfileColumns(t)
	var undeclared []string
	for key := range ownerish {
		if refs[key] {
			continue
		}
		if _, ok := unreferencedProfileColumns[key]; ok {
			continue
		}
		undeclared = append(undeclared, key.table+"."+key.column)
	}
	sort.Strings(undeclared)
	if len(undeclared) > 0 {
		t.Errorf("column(s) hold a profile id with no foreign key and no entry in "+
			"unreferencedProfileColumns:\n  %s\n\n"+
			"An FK sweep cannot see these. Classify each in erasureRules and list it "+
			"in unreferencedProfileColumns.", strings.Join(undeclared, "\n  "))
	}
	// And everything enumerated must actually be classified.
	classified := classifiedColumns(t)
	for key := range unreferencedProfileColumns {
		if !classified[key] && !jobsSchemaCovers(key, refs[key]) && !erpCovers(key) {
			t.Errorf("%s.%s is enumerated as an FK-less profile column but has no erasure rule",
				key.table, key.column)
		}
	}
}

// Keeping somebody's data after they asked you to delete it is a decision, and a
// decision with no stated reason is one nobody can defend to a regulator.
func TestSurvivingRowsSayWhy(t *testing.T) {
	t.Parallel()
	for _, rule := range plannedErasureRulesForTest(t) {
		if rule.Action != privacy.ErasureRetain && rule.Action != privacy.ErasureScrub {
			continue
		}
		if strings.TrimSpace(rule.Reason) == "" {
			t.Errorf("%s.%s is %s with no Reason", rule.Table, rule.Column, rule.Action)
		}
	}
}

func TestEveryStatementIsParameterised(t *testing.T) {
	t.Parallel()
	for _, rule := range plannedErasureRulesForTest(t) {
		stmt := rule.Statement()
		if rule.Action == privacy.ErasureRetain {
			if stmt != "" {
				t.Errorf("%s.%s is retained but renders a statement", rule.Table, rule.Column)
			}
			continue
		}
		if !strings.Contains(stmt, "$1") {
			t.Errorf("%s.%s runs an unparameterised statement: %s", rule.Table, rule.Column, stmt)
		}
		target := rule.Table
		if erpPrivacyTables[tableColumn{rule.Table, rule.Column}] {
			// The ERP names its tables without a schema; the pool's search path finds them.
			_, target, _ = strings.Cut(rule.Table, ".")
		}
		if !strings.Contains(stmt, target) {
			t.Errorf("%s.%s renders a statement against a different table: %s",
				rule.Table, rule.Column, stmt)
		}
	}
}

// ------------------------------------------------------------- execution

// The data an erasure most obviously must reach. Each of these survived at least
// one of the two lists this plan replaced.
func TestEraseProfileDataReachesTheDataThatWasBeingLeftBehind(t *testing.T) {
	t.Parallel()
	rec := &erasureRecorder{
		present: []string{
			"linear_job.jobtrace_applicant_profile",
			"linear_job.resumes",
		},
		// What a binary without a Jobs plan reads from the schema instead.
		catalog: stubCatalog{
			refTables:  []string{"jobtrace_applicant_profile", "resumes"},
			refColumns: []string{"profile_id", "owner_profile_id"},
			refActions: []string{"c", "c"},
		},
	}
	if err := testPrivacyPlan(t).Erase(context.Background(), rec, "profile-1"); err != nil {
		t.Fatalf("erase: %v", err)
	}
	joined := strings.Join(rec.statements, "\n---\n")
	// linear-job's plan clears the applicant vault in place; the schema
	// fallback deletes it.
	vault := []string{"delete from linear_job.jobtrace_applicant_profile where profile_id = $1"}
	if registeredJobsPlan() != nil {
		vault = []string{
			"update linear_job.jobtrace_applicant_profile", // special-category data
			"gender = '', veteran_status = ''",             // the applicant vault
		}
	}
	for _, want := range append(vault,
		"delete from linear_job.resumes",                   // the CV itself
		"delete from public.voice_profiles",                // the voice sample
		"delete from public.learning_ai_audit",             // every prompt they sent
		"delete from public.yjs_documents",                 // the bodies of their boards
		"delete from crm_ops.collab_boards",                // their canvases and rooms
		"delete from public.interview_sessions",            // notes and recommendations
		"delete from public.code_drafts",                   // their unsaved code
		"delete from public.problem_submissions",           // their solutions
		"delete from crm_ops.product_feedback_screenshots", // a picture of their screen
		"set contact_email = '', allow_contact = false",    // the address they typed
		"invitee_name = '', invitee_email = ''",            // their details on another calendar
		"client_ip = '', user_agent = ''",                  // their IP on a crash report
		"deleted_at = coalesce(deleted_at, now())",         // their public comments
	) {
		if !strings.Contains(joined, want) {
			t.Errorf("erasure did not run %q", want)
		}
	}
	// The support report itself is kept: the bug it describes is still real.
	if strings.Contains(joined, "delete from crm_ops.tickets where") {
		t.Error("erasure deleted the support report itself, which must survive")
	}
	// Financial records are kept under Art. 17(3)(b).
	for _, forbidden := range []string{
		"delete from billing.purchases",
		"delete from billing.meter_ledger",
		"delete from billing.subscription_events",
	} {
		if strings.Contains(joined, forbidden) {
			t.Errorf("erasure removed a financial record: %q", forbidden)
		}
	}
	for _, arg := range rec.args {
		if arg != "profile-1" {
			t.Fatalf("statement was parameterised with %v, want the profile id", arg)
		}
	}
}

// A support report outlives the person who filed it, because the bug is still
// real, so everything on it that identifies them has to be cleared by the plan
// rather than by the row going away: the address they typed, the IP address and
// user agent captured with it, and the name on each reply they wrote.
func TestEraseProfileDataScrubsWhatARetainedSupportReportStillCarries(t *testing.T) {
	t.Parallel()
	rec := &erasureRecorder{}
	if err := testPrivacyPlan(t).Erase(context.Background(), rec, "profile-1"); err != nil {
		t.Fatalf("erase: %v", err)
	}
	statement := func(prefix string) string {
		for _, stmt := range rec.statements {
			if flat := strings.Join(strings.Fields(stmt), " "); strings.HasPrefix(flat, prefix) {
				return flat
			}
		}
		return ""
	}
	report := statement("update crm_ops.tickets set")
	if report == "" {
		t.Fatal("no statement scrubs the support report")
	}
	for _, want := range []string{
		"contact_email = ''", "allow_contact = false", "client_ip = ''", "user_agent = ''",
		"where reporter_profile_id = $1",
	} {
		if !strings.Contains(report, want) {
			t.Errorf("the support report scrub does not contain %q:\n  %s", want, report)
		}
	}
	// A row that only carries an IP address and user agent must still match.
	if !strings.Contains(report, "client_ip <> ''") || !strings.Contains(report, "user_agent <> ''") {
		t.Errorf("the support report scrub skips rows that carry only an IP address or user agent:\n  %s", report)
	}
	replies := statement("update crm_ops.ticket_comments set")
	if want := "update crm_ops.ticket_comments set author_profile_id = null, author_name = '' where author_profile_id = $1"; replies != want {
		t.Errorf("reply scrub:\n  got  %s\n  want %s", replies, want)
	}
}

// A board's body lives in public.yjs_documents under a name that only the
// collab board, interview and profile rows know. The plan has to find those names
// before it deletes the rows that hold them, and rotate the personal room code
// only after the room it named has been emptied.
func TestEraseProfileDataDeletesRoomBodiesBeforeTheRowsThatNameThem(t *testing.T) {
	t.Parallel()
	rec := &erasureRecorder{}
	if err := testPrivacyPlan(t).Erase(context.Background(), rec, "profile-1"); err != nil {
		t.Fatalf("erase: %v", err)
	}
	index := func(prefix string) int {
		for i, stmt := range rec.statements {
			if strings.HasPrefix(strings.Join(strings.Fields(stmt), " "), prefix) {
				return i
			}
		}
		return -1
	}
	bodies := index("delete from public.yjs_documents")
	canvases := index("delete from crm_ops.collab_boards")
	sessions := index("delete from public.interview_sessions")
	rotation := index("update public.profiles set personal_room_code")
	if bodies < 0 || canvases < 0 || sessions < 0 || rotation < 0 {
		t.Fatalf("missing statement: bodies=%d canvases=%d sessions=%d rotation=%d", bodies, canvases, sessions, rotation)
	}
	if bodies > canvases || bodies > sessions {
		t.Errorf("room bodies are deleted at %d, after the boards (%d) or sessions (%d) that name them", bodies, canvases, sessions)
	}
	if rotation < bodies {
		t.Errorf("the personal room code is rotated at %d, before its body is deleted at %d", rotation, bodies)
	}
	// Every kind of document name must be derived from the person's own rows.
	flat := strings.Join(strings.Fields(rec.statements[bodies]), " ")
	for _, want := range []string{
		"select cb.room_code from crm_ops.collab_boards cb where cb.owner_profile_id = $1",
		"select 'interview:' || id::text from public.interview_sessions where owner_profile_id = $1",
		"select p.personal_room_code from public.profiles p where p.id = $1",
	} {
		if !strings.Contains(flat, want) {
			t.Errorf("the room-body delete does not select %q:\n  %s", want, flat)
		}
	}
}

// The booking scrub cleared the invitee columns and left every queued and
// delivered notification for that booking holding a copy of them, plus the
// manage token. Those rows are found through the booker link, so they have to
// go before the scrub drops it.
func TestEraseProfileDataDeletesBookingNoticesBeforeUnlinkingTheBooker(t *testing.T) {
	t.Parallel()
	rec := &erasureRecorder{}
	if err := testPrivacyPlan(t).Erase(context.Background(), rec, "profile-1"); err != nil {
		t.Fatalf("erase: %v", err)
	}
	notices, unlink := -1, -1
	for i, stmt := range rec.statements {
		flat := strings.Join(strings.Fields(stmt), " ")
		switch {
		case strings.HasPrefix(flat, "delete from crm_ops.calendly_booking_outbox where booking_id in (select id from crm_ops.appointments where booker_profile_id = $1)"):
			notices = i
		case strings.HasPrefix(flat, "update crm_ops.appointments set booker_profile_id = null"):
			unlink = i
		}
	}
	if notices < 0 || unlink < 0 || notices > unlink {
		t.Fatalf("booking notices deleted at %d, booker unlinked at %d", notices, unlink)
	}
}

// Authored content keeps its operator's byline only as an anonymous row. The
// address is a direct identifier, so it goes with the profile link — and it goes
// only on the rows that link selects, because some rows carry two operators and
// erasing one must not blank the other.
func TestEraseProfileDataClearsOperatorBylineAddressesOnTheirOwnRowsOnly(t *testing.T) {
	t.Parallel()
	rec := &erasureRecorder{}
	if err := testPrivacyPlan(t).Erase(context.Background(), rec, "profile-1"); err != nil {
		t.Fatalf("erase: %v", err)
	}
	flat := make([]string, len(rec.statements))
	for i, stmt := range rec.statements {
		flat[i] = strings.Join(strings.Fields(stmt), " ")
	}
	for _, byline := range []struct{ table, who string }{
		{"public.memory_room_annotations", "updated_by"},
		{"public.memory_room_overrides", "updated_by"},
		{"public.memory_scene_display", "updated_by"},
		{"public.memory_scene_images", "created_by"},
		{"public.memory_scene_overrides", "created_by"},
		{"public.memory_scene_overrides", "updated_by"},
		{"public.memory_scene_retirements", "retired_by"},
	} {
		want := fmt.Sprintf("update %[1]s set %[2]s_profile_id = null, %[2]s_email = null where %[2]s_profile_id = $1",
			byline.table, byline.who)
		found := false
		for _, stmt := range flat {
			found = found || stmt == want
		}
		if !found {
			t.Errorf("no statement clears %s.%s_email together with its profile link, want:\n  %s",
				byline.table, byline.who, want)
		}
	}
	// And no statement anywhere clears an address except on the rows selected by
	// the profile column of the same byline.
	cleared := regexp.MustCompile(`\b([a-z]+(?:_by)?)_email = null\b`)
	for _, stmt := range flat {
		for _, match := range cleared.FindAllStringSubmatch(stmt, -1) {
			if match[1] == "user" && (strings.HasPrefix(stmt, "update kernel.audit_logs ") || strings.HasPrefix(stmt, "update kernel.audit_logs_archive ")) &&
				strings.Contains(stmt, " where actor_profile_id = $1") {
				continue
			}
			if !strings.Contains(stmt, " where "+match[1]+"_profile_id = $1") {
				t.Errorf("%s_email is cleared without being scoped to %s_profile_id = $1: %s",
					match[1], match[1], stmt)
			}
		}
	}
}

// An erased learner's comment kept its words, and a moderated one kept their
// address and name too, copied into the audit row's JSON, which the actor-keyed
// audit scrub never reached.
func TestEraseProfileDataOverwritesCommentWordsAndTheirModerationCopies(t *testing.T) {
	t.Parallel()
	rec := &erasureRecorder{}
	if err := testPrivacyPlan(t).Erase(context.Background(), rec, "profile-1"); err != nil {
		t.Fatalf("erase: %v", err)
	}
	var comment, moderation string
	for _, stmt := range rec.statements {
		flat := strings.Join(strings.Fields(stmt), " ")
		switch {
		case strings.HasPrefix(flat, "update public.orbit_comments set profile_id = null"):
			comment = flat
		case strings.HasPrefix(flat, "update kernel.audit_logs ") && strings.Contains(flat, "resource = 'orbit_comments'"):
			moderation = flat
		}
	}
	if !strings.Contains(comment, "body = '[erased]'") || !strings.HasSuffix(comment, "where profile_id = $1") {
		t.Errorf("the comment scrub keeps the words or is not scoped to the person:\n  %s", comment)
	}
	for _, want := range []string{
		"before_json - '{authorEmail,authorName,body}'::text[]",
		"(after_json -> 'comment') - '{authorEmail,authorName,body}'::text[]",
		"before_json ->> 'profileId' = $1::uuid::text",
		"after_json #>> '{comment,profileId}' = $1::uuid::text",
	} {
		if !strings.Contains(moderation, want) {
			t.Errorf("the moderation audit scrub does not contain %q:\n  %s", want, moderation)
		}
	}
}

// Extension-clipped jobs are private catalog rows: a null owner means public,
// so erasure must delete them rather than unlink them, after the person's own
// rows that point at a job, and must first promote any public duplicate whose
// canonical parent is one of those clips (canonical_job_id is ON DELETE SET
// NULL and search reads only is_canonical rows).
func TestEraseProfileDataDeletesClippedJobsWithoutHidingPublicDuplicates(t *testing.T) {
	t.Parallel()
	requireJobsPlan(t)
	rec := &erasureRecorder{present: []string{
		"linear_job.jobtrace_applications",
		"linear_job.jobtrace_bookmarks",
		"linear_job.jobtrace_jobs",
	}}
	if err := testPrivacyPlan(t).Erase(context.Background(), rec, "profile-1"); err != nil {
		t.Fatalf("erase: %v", err)
	}
	position := func(fragment string) int {
		for i, stmt := range rec.statements {
			if strings.Contains(stmt, fragment) {
				return i
			}
		}
		return -1
	}
	jobs := position("delete from linear_job.jobtrace_jobs where owner_profile_id = $1")
	if jobs < 0 {
		t.Fatal("erasure never deleted the person's clipped jobs")
	}
	stmt := rec.statements[jobs]
	if strings.Contains(stmt, "set owner_profile_id = null") {
		t.Fatalf("clipped jobs are unlinked (published) instead of deleted: %s", stmt)
	}
	promote := strings.Index(stmt, "set canonical_job_id = null, is_canonical = true")
	if promote < 0 || promote > strings.Index(stmt, "delete from linear_job.jobtrace_jobs") {
		t.Fatalf("public duplicates of a clipped job are not promoted before the delete: %s", stmt)
	}
	if !strings.Contains(stmt, "owner_profile_id is distinct from $1") {
		t.Fatalf("promotion is not limited to other people's rows: %s", stmt)
	}
	// One public winner per clip (as migration 418 repairs it), not every child:
	// three canonical copies of one posting are duplicates in search.
	if !strings.Contains(stmt, "distinct on (c.canonical_job_id)") ||
		!strings.Contains(stmt, "canonical_job_id = case when j.id = w.winner_id then null else w.winner_id end") {
		t.Fatalf("a clip's public children are not collapsed under one winner: %s", stmt)
	}
	if move := strings.Index(stmt, "insert into linear_job.jobtrace_job_sources"); move < 0 ||
		move > strings.Index(stmt, "delete from linear_job.jobtrace_jobs") {
		t.Fatalf("the clip's source sightings are not moved to the winner before the delete: %s", stmt)
	}
	for _, before := range []string{
		"delete from linear_job.jobtrace_applications",
		"delete from linear_job.jobtrace_bookmarks",
	} {
		if at := position(before); at < 0 || at > jobs {
			t.Errorf("%q must run before the clipped jobs are deleted (at %d, jobs at %d)", before, at, jobs)
		}
	}
}

// A missing linear_job table must be skipped, not run. The schema moved to the
// jobs service at cutover, so a pad database may not have it — and a statement
// against a missing relation aborts the whole erasure transaction, which would
// turn "your account is deleted" into a 500 for everybody.
func TestOptionalTablesAreSkippedWhenAbsent(t *testing.T) {
	t.Parallel()
	rec := &erasureRecorder{present: nil}
	if err := testPrivacyPlan(t).Erase(context.Background(), rec, "profile-1"); err != nil {
		t.Fatalf("erase: %v", err)
	}
	for _, stmt := range rec.statements {
		if strings.Contains(stmt, "linear_job.") {
			t.Errorf("ran a statement against an absent table: %s", stmt)
		}
	}
	// The rest of the plan still ran.
	if len(rec.statements) < 50 {
		t.Errorf("only %d statements ran with linear_job absent; the plan was skipped",
			len(rec.statements))
	}
}

// An erasure that fails halfway must surface the error so the caller rolls back.
// Reporting success on a partial erasure is worse than failing: the account is
// told it is gone, and the audit log agrees.
func TestEraseProfileDataStopsOnTheFirstFailure(t *testing.T) {
	t.Parallel()
	rec := &erasureRecorder{failOn: 3}
	err := testPrivacyPlan(t).Erase(context.Background(), rec, "profile-1")
	if err == nil {
		t.Fatal("erasure swallowed a failed statement")
	}
	if !strings.Contains(err.Error(), "erase public.") {
		t.Errorf("error does not name the table that failed: %v", err)
	}
	if len(rec.statements) != 3 {
		t.Errorf("kept going after a failure: ran %d statements", len(rec.statements))
	}
}
