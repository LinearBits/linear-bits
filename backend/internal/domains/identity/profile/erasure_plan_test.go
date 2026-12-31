package profile

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/LinearBits/linear-bits/db"
	"github.com/LinearBits/linear-bits/internal/platform/privacy"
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
	if sql == "SET LOCAL search_path = erp, public" || sql == "select set_config('search_path', $1, true)" {
		return pgconn.CommandTag{}, nil
	}
	e.statements = append(e.statements, sql)
	e.args = append(e.args, args...)
	if e.failOn == len(e.statements) {
		return pgconn.CommandTag{}, errors.New("boom")
	}
	return pgconn.CommandTag{}, nil
}

func (e *erasureRecorder) QueryRow(_ context.Context, sql string, args ...any) pgx.Row {
	return stubRow{searchPath: sql == "SHOW search_path", present: e.present, catalog: e.catalog, erpProbe: len(args) == 1 && args[0] == "erp"}
}

type stubRow struct {
	searchPath bool
	present    []string
	catalog    stubCatalog
	erpProbe   bool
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
	if r.searchPath {
		*dest[0].(*string) = "identity, public"
		return nil
	}
	if r.erpProbe {
		target, ok := dest[0].(*string)
		if !ok {
			return errors.New("unexpected ERP table scan target")
		}
		for _, table := range r.present {
			if table == "erp.workspace_members" {
				*target = "workspace_members"
				return nil
			}
		}
		return pgx.ErrNoRows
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
		`(?im)^\s*([a-z_0-9]+)\s+[^,\n]*?references\s+identity\.users\b`)
	inlineFKPattern = regexp.MustCompile(
		`(?im)^\s*(?:constraint\s+[a-z_0-9]+\s+)?foreign\s+key\s*\(([^)]*)\)\s*references\s+identity\.users\b`)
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
		`(?is)^\s*add\s+(?:constraint\s+[a-z_0-9]+\s+)?foreign\s+key\s*\(([^)]*)\)\s*references\s+(?:(?:identity|public)\.)?users\b`)
	referencesProfilesPattern = regexp.MustCompile(`(?is)\breferences\s+identity\.users\b`)
	sqlLineCommentPattern     = regexp.MustCompile(`(?m)--[^\n]*`)
	// A column that names a profile but declares no foreign key. This is the
	// class that hid video.voice_profiles.owner_key from every previous
	// erasure list: it holds the profile id as text, so no FK sweep could see
	// it, and both paths walked straight past somebody's voice recording.
	ownerishColumnPattern = regexp.MustCompile(
		`(?im)^\s*([a-z_0-9]*profile_id|owner_key)\s+(uuid|text)\b([^,\n]*)`)
)

type tableColumn struct{ table, column string }

// alterProfileRefs lists the columns that ALTER TABLE statements in one
// migration point at identity.users: ADD COLUMN ... REFERENCES, wherever the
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
// foreign key to identity.users. Each needs a rule exactly like an FK column
// does; they are listed here because no schema sweep can derive them.
var unreferencedProfileColumns = map[tableColumn]string{
	{"platform.admin_product_update_campaigns", "cursor_profile_id"}: "Campaign delivery cursor can contain a profile id without a foreign key.",
	{"video.youtube_studio_preferences", "profile_id"}:               "Per-admin preferences and API key use a text profile id without a foreign key.",
	{"video.voice_profiles", "owner_key"}:                            "Profile id stored as text. Points at the voice sample on disk.",
	{"video.voice_jobs", "owner_key"}:                                "Profile id stored as text.",
	{"video.voice_jobs", "profile_id"}:                               "References voice_profiles(id), not identity.users(id).",
	{"learn.learning_skill_evidence", "profile_id"}: "Projection off problem_attempts; " +
		"denormalised profile_id with no FK of its own.",
	{"learn.problem_canvas_versions", "profile_id"}: "References the owned canvas through a composite foreign key.",
	{"jobs.jobtrace_applicant_profile", "profile_id"}: "Pre-cutover copy of the " +
		"applicant vault; the live table lives in the jobs schema.",
	{"jobs.jobtrace_email_apply_resolution_audit", "profile_id"}: "Append-only " +
		"credit-restoration audit; profile_id is not null and carries no FK.",
	{"jobs.jobtrace_ai_apply_screenshot_objects", "profile_id"}: "AI Apply screenshot ownership is recorded without a profile FK.",
	{"jobs.jobtrace_device_notes", "profile_id"}:                "Per-device notes use the Jobs profile ID without a profile FK.",
	{"jobs.jobtrace_extension_pairing_codes", "profile_id"}:     "Extension pairing codes identify their owner without a profile FK.",
	{"jobs.jobtrace_job_reports", "profile_id"}:                 "Listing reports identify the submitter without a profile FK.",
	{"collab.yjs_documents", "name"}: "Board bodies, keyed by the room code of a " +
		"collab board, 'interview:' + a session id, or a personal room code. Nothing " +
		"references them, so only the plan connects one to the person who drew it.",
	{"collab.collab_profiles", "personal_room_code"}: "The code that names a person's " +
		"personal Yjs room; knowing it is enough to join and write there.",
	{"collab.calendly_booking_outbox", "booking_id"}: "Notification payloads " +
		"copy the booker's contact details; only the appointment names the booker.",
	{"platform.audit_logs", "before_json"}: "Community moderation rows copy the " +
		"comment, its author's profileId, address and name included, into the JSON.",
	{"platform.audit_logs_archive", "before_json"}:      "The same rows once archived.",
	{"platform.audit_logs_archive", "actor_profile_id"}: "Historical audit archive actor link.",
}

type migrationSQLFile struct {
	name string
	body []byte
}

func allMigrationSQLForTest(t *testing.T) []migrationSQLFile {
	t.Helper()
	var out []migrationSQLFile
	err := fs.WalkDir(db.Migrations, "migrations", func(path string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() || !strings.HasSuffix(d.Name(), ".sql") {
			return err
		}
		body, err := fs.ReadFile(db.Migrations, path)
		if err != nil {
			return fmt.Errorf("read %s: %w", path, err)
		}
		out = append(out, migrationSQLFile{name: strings.TrimPrefix(path, "migrations/"), body: body})
		return nil
	})
	if err != nil {
		t.Fatalf("read migrations: %v", err)
	}
	extraRoots := []string{
		filepath.Join("..", "..", "..", "..", "..", "extensions", "study-journal", "backend", "migrations"),
		filepath.Join("..", "..", "..", "..", "..", "..", "linear-erp", "backend", "db", "migrations"),
		filepath.Join("..", "..", "..", "..", "..", "..", "linear-job", "backend", "db", "migrations"),
	}
	for _, root := range extraRoots {
		if _, statErr := os.Stat(root); statErr != nil {
			continue
		}
		walkErr := filepath.WalkDir(root, func(p string, d fs.DirEntry, wErr error) error {
			if wErr != nil || d.IsDir() || !strings.HasSuffix(d.Name(), ".sql") {
				return wErr
			}
			rel, rErr := filepath.Rel(root, p)
			if rErr != nil {
				return rErr
			}
			body, rErr := os.ReadFile(p)
			if rErr != nil {
				return rErr
			}
			out = append(out, migrationSQLFile{name: filepath.ToSlash(rel), body: body})
			return nil
		})
		if walkErr != nil {
			t.Fatalf("walk %s: %v", root, walkErr)
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i].name < out[j].name })
	return out
}

func schemaProfileColumns(t *testing.T) (refs map[tableColumn]bool, ownerish map[tableColumn]bool) {
	t.Helper()
	refs = map[tableColumn]bool{}
	ownerish = map[tableColumn]bool{}
	dropped := map[string]bool{}
	for _, file := range allMigrationSQLForTest(t) {
		src := string(file.body)
		for _, drop := range dropTablePattern.FindAllStringSubmatch(src, -1) {
			dropped[strings.ToLower(drop[1])] = true
		}
		for _, table := range createTablePattern.FindAllStringSubmatch(src, -1) {
			name, columns := strings.ToLower(table[1]), table[2]
			for _, line := range strings.Split(columns, "\n") {
				if fk := inlineFKPattern.FindStringSubmatch(line); fk != nil {
					for _, col := range strings.Split(fk[1], ",") {
						refs[tableColumn{name, strings.ToLower(strings.TrimSpace(col))}] = true
					}
					continue
				}
				if notAColumn.MatchString(line) {
					continue
				}
				for _, ref := range profileRefPattern.FindAllStringSubmatch(line, -1) {
					refs[tableColumn{name, strings.ToLower(ref[1])}] = true
				}
				for _, own := range ownerishColumnPattern.FindAllStringSubmatch(line, -1) {
					if strings.Contains(strings.ToLower(own[3]), "references") {
						continue
					}
					ownerish[tableColumn{name, strings.ToLower(own[1])}] = true
				}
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
    references identity.users (id) on delete set null;

create index if not exists grants_admin_history_idx on billing.grants (created_at desc);`,
			[]tableColumn{{"billing.grants", "revoked_by_profile_id"}}},
		{"upper case, several columns, one reference (migration 173)", `
ALTER TABLE identity.users
  ADD COLUMN IF NOT EXISTS account_status TEXT NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS suspended_by_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL;`,
			[]tableColumn{{"identity.users", "suspended_by_user_id"}}},
		{"named foreign key over two columns", `
alter table public.things
  add constraint things_people_fk foreign key (author_id, editor_id) references identity.users (id);`,
			[]tableColumn{{"public.things", "author_id"}, {"public.things", "editor_id"}}},
		{"unnamed foreign key, if exists and only", `
alter table if exists only public.things add foreign key (owner_id) references users(id);`,
			[]tableColumn{{"public.things", "owner_id"}}},
		{"a definition with a comma inside brackets", `
alter table public.things
  add column weight numeric(10,2) check (weight in (1,2)),
  add column reviewer_id uuid references identity.users (id);`,
			[]tableColumn{{"public.things", "reviewer_id"}}},
		{"other tables, other actions and comments are not profile references", `
-- alter table public.things add column ghost_id uuid references identity.users (id);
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

// crossSchemaIdentityRef reports whether key is a user-owning column in a
// non-identity schema (which in v2 intentionally omits cross-schema foreign keys).
func crossSchemaIdentityRef(key tableColumn) bool {
	schema, _, ok := strings.Cut(key.table, ".")
	if !ok || schema == "identity" || schema == "public" {
		return false
	}
	if key.column == "user_id" || key.column == "profile_id" || key.column == "owner_key" ||
		strings.HasSuffix(key.column, "_profile_id") {
		return true
	}
	switch key {
	case tableColumn{"billing.stripe_webhook_events", "dismissed_by"},
		tableColumn{"learn.study_group_passes", "creator_id"},
		tableColumn{"platform.admin_platform_report_runs", "requested_by"},
		tableColumn{"platform.admin_platform_report_settings", "updated_by"},
		tableColumn{"platform.admin_product_update_campaigns", "created_by"},
		tableColumn{"platform.admin_product_update_starters", "updated_by"},
		tableColumn{"platform.analytics_integration_configs", "updated_by"},
		tableColumn{"platform.client_error_triage", "updated_by"},
		tableColumn{"platform.feature_flag_overrides", "updated_by"},
		tableColumn{"platform.feedback_saved_replies", "created_by"},
		tableColumn{"platform.ops_alert_events", "acknowledged_by"}:
		return true
	}
	return false
}

// If this fails, a migration added somewhere to keep a profile id and nobody
// said what erasure should do with it. Add a rule to erasureRules — delete if
// the row is that person's, scrub if it outlives them, retain with a reason if
// it is somebody else's record.
func TestEveryProfileReferenceIsClassified(t *testing.T) {
	t.Parallel()
	refs, ownerish := schemaProfileColumns(t)
	allCols := schemaColumns(t)
	for table, cols := range allCols {
		for col := range cols {
			k := tableColumn{table, col}
			if ownerish[k] || crossSchemaIdentityRef(k) {
				refs[k] = true
			}
		}
	}
	if len(refs) < 100 {
		t.Fatalf("only found %d profiles references in the migrations; the scan is broken, "+
			"not the schema", len(refs))
	}
	classified := classifiedColumns(t)
	var missing []string
	for key := range refs {
		if !classified[key] && !jobsSchemaCovers(key, true) && !erpCovers(key) && !learnCovers(key) {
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
	allCols := schemaColumns(t)
	var unknown []string
	for _, rule := range plannedErasureRulesForTest(t) {
		key := tableColumn{strings.ToLower(rule.Table), strings.ToLower(rule.Column)}
		if cols := allCols[key.table]; cols != nil && cols[key.column] {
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
// hand. In v2, non-identity schemas hold user references without cross-schema
// FKs and are verified by TestEveryProfileReferenceIsClassified above; any
// unreferenced column within identity.* or non-standard columns still must be listed.
func TestProfileColumnsWithoutForeignKeysAreEnumerated(t *testing.T) {
	t.Parallel()
	refs, ownerish := schemaProfileColumns(t)
	var undeclared []string
	for key := range ownerish {
		if refs[key] || crossSchemaIdentityRef(key) {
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
		if !classified[key] && !jobsSchemaCovers(key, refs[key]) && !erpCovers(key) && !learnCovers(key) {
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
			"jobs.jobtrace_applicant_profile",
			"jobs.resumes",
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
	vault := []string{"delete from jobs.jobtrace_applicant_profile where profile_id = $1"}
	if registeredJobsPlan() != nil {
		vault = []string{
			"update jobs.jobtrace_applicant_profile", // special-category data
			"gender = '', veteran_status = ''",       // the applicant vault
		}
	}
	for _, want := range append(vault,
		"delete from jobs.resumes",                          // the CV itself
		"delete from video.voice_profiles",                  // the voice sample
		"delete from collab.yjs_documents",                  // the bodies of their boards
		"delete from collab.collab_boards",                  // their canvases and rooms
		"delete from collab.interview_sessions",             // notes and recommendations
		"delete from platform.product_feedback_screenshots", // a picture of their screen
		"set contact_email = '', allow_contact = false",     // the address they typed
		"invitee_name = '', invitee_email = ''",             // their details on another calendar
		"client_ip = '', user_agent = ''",                   // their IP on a crash report
	) {
		if !strings.Contains(joined, want) {
			t.Errorf("erasure did not run %q", want)
		}
	}
	if learnEmbedded {
		for _, want := range []string{
			"delete from learn.learning_ai_audit",      // every prompt they sent
			"delete from learn.code_drafts",            // their unsaved code
			"delete from learn.problem_submissions",    // their solutions
			"deleted_at = coalesce(deleted_at, now())", // their public comments
		} {
			if !strings.Contains(joined, want) {
				t.Errorf("erasure did not run %q", want)
			}
		}
	}
	// The support report itself is kept: the bug it describes is still real.
	if strings.Contains(joined, "delete from platform.feedback_tickets where") {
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
	report := statement("update platform.feedback_tickets set")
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
	replies := statement("update platform.feedback_ticket_comments set")
	if want := "update platform.feedback_ticket_comments set author_profile_id = null, author_name = '' where author_profile_id = $1"; replies != want {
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
	bodies := index("delete from collab.yjs_documents")
	canvases := index("delete from collab.collab_boards")
	sessions := index("delete from collab.interview_sessions")
	rotation := index("update collab.collab_profiles set personal_room_code")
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
		"select cb.room_code from collab.collab_boards cb where cb.owner_profile_id = $1",
		"select 'interview:' || id::text from collab.interview_sessions where owner_profile_id = $1",
		"select cp.personal_room_code from collab.collab_profiles cp where cp.user_id = $1",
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
		case strings.HasPrefix(flat, "delete from collab.calendly_booking_outbox where booking_id in (select id from collab.appointments where booker_profile_id = $1)"):
			notices = i
		case strings.HasPrefix(flat, "update collab.appointments set booker_profile_id = null"):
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
	requireLearnPlan(t)
	rec := &erasureRecorder{}
	if err := testPrivacyPlan(t).Erase(context.Background(), rec, "profile-1"); err != nil {
		t.Fatalf("erase: %v", err)
	}
	flat := make([]string, len(rec.statements))
	for i, stmt := range rec.statements {
		flat[i] = strings.Join(strings.Fields(stmt), " ")
	}
	for _, byline := range []struct{ table, who string }{
		{"learn.memory_room_annotations", "updated_by"},
		{"learn.memory_room_overrides", "updated_by"},
		{"learn.memory_scene_display", "updated_by"},
		{"learn.memory_scene_images", "created_by"},
		{"learn.memory_scene_overrides", "created_by"},
		{"learn.memory_scene_overrides", "updated_by"},
		{"learn.memory_scene_retirements", "retired_by"},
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
			if match[1] == "user" && (strings.HasPrefix(stmt, "update platform.audit_logs ") || strings.HasPrefix(stmt, "update platform.audit_logs_archive ")) &&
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
	requireLearnPlan(t)
	rec := &erasureRecorder{}
	if err := testPrivacyPlan(t).Erase(context.Background(), rec, "profile-1"); err != nil {
		t.Fatalf("erase: %v", err)
	}
	var comment, moderation string
	for _, stmt := range rec.statements {
		flat := strings.Join(strings.Fields(stmt), " ")
		switch {
		case strings.HasPrefix(flat, "update learn.orbit_comments set profile_id = null"):
			comment = flat
		case strings.HasPrefix(flat, "update platform.audit_logs ") && strings.Contains(flat, "resource = 'orbit_comments'"):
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
		"jobs.jobtrace_applications",
		"jobs.jobtrace_bookmarks",
		"jobs.jobtrace_jobs",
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
	jobs := position("delete from jobs.jobtrace_jobs where owner_profile_id = $1")
	if jobs < 0 {
		t.Fatal("erasure never deleted the person's clipped jobs")
	}
	stmt := rec.statements[jobs]
	if strings.Contains(stmt, "set owner_profile_id = null") {
		t.Fatalf("clipped jobs are unlinked (published) instead of deleted: %s", stmt)
	}
	promote := strings.Index(stmt, "set canonical_job_id = null, is_canonical = true")
	if promote < 0 || promote > strings.Index(stmt, "delete from jobs.jobtrace_jobs") {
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
	if move := strings.Index(stmt, "insert into jobs.jobtrace_job_sources"); move < 0 ||
		move > strings.Index(stmt, "delete from jobs.jobtrace_jobs") {
		t.Fatalf("the clip's source sightings are not moved to the winner before the delete: %s", stmt)
	}
	for _, before := range []string{
		"delete from jobs.jobtrace_applications",
		"delete from jobs.jobtrace_bookmarks",
	} {
		if at := position(before); at < 0 || at > jobs {
			t.Errorf("%q must run before the clipped jobs are deleted (at %d, jobs at %d)", before, at, jobs)
		}
	}
}

// A missing jobs table must be skipped, not run. The schema moved to the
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
		if strings.Contains(stmt, "jobs.") {
			t.Errorf("ran a statement against an absent table: %s", stmt)
		}
	}
	// The rest of the plan still ran.
	if len(rec.statements) < 50 {
		t.Errorf("only %d statements ran with jobs absent; the plan was skipped",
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
	if !strings.Contains(err.Error(), "erase identity.") {
		t.Errorf("error does not name the table that failed: %v", err)
	}
	if len(rec.statements) != 3 {
		t.Errorf("kept going after a failure: ran %d statements", len(rec.statements))
	}
}
