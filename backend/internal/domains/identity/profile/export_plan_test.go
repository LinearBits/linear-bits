package profile

import (
	"encoding/json"
	"io/fs"
	"regexp"
	"slices"
	"sort"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/db"
	"github.com/LinearBits/linear-bits/internal/platform/privacy"
	"github.com/jackc/pgx/v5/pgtype"
)

// Erasure and export answer the same question from opposite ends: which rows are
// this person's own? A table the erasure plan deletes is, by that plan's own
// definition, theirs — so it must either come back in a portability request or
// say why not. Before this pair of lists existed the export returned two learn
// tables out of the sixty the erasure path deleted, and nothing anywhere
// compared them.
func TestEveryErasedTableIsExportedOrExempt(t *testing.T) {
	t.Parallel()
	exported := map[string]bool{}
	for _, query := range plannedExportQueriesForTest(t) {
		exported[strings.ToLower(query.Table)] = true
	}
	exempt := plannedExportExemptForTest(t)
	var unaccounted []string
	for _, rule := range plannedErasureRulesForTest(t) {
		if rule.Action != privacy.ErasureDelete {
			continue
		}
		table := strings.ToLower(rule.Table)
		if exported[table] {
			continue
		}
		if _, ok := exempt[table]; ok {
			continue
		}
		unaccounted = append(unaccounted, table)
	}
	sort.Strings(unaccounted)
	if len(unaccounted) > 0 {
		t.Errorf("%d table(s) are erased as the person's own data but are neither "+
			"exported nor exempt:\n  %s\n\nAdd each to exportQueries, or to "+
			"exportExempt with the reason it is not portable.",
			len(unaccounted), strings.Join(unaccounted, "\n  "))
	}
}

// The mirror: an exemption for a table nobody erases is a stale note that will
// outlive the reader who understood it.
func TestExportExemptionsAreLive(t *testing.T) {
	t.Parallel()
	erased := map[string]bool{}
	for _, rule := range plannedErasureRulesForTest(t) {
		if rule.Action == privacy.ErasureDelete {
			erased[strings.ToLower(rule.Table)] = true
		}
	}
	exempt := plannedExportExemptForTest(t)
	for table, reason := range exempt {
		if !erased[strings.ToLower(table)] {
			t.Errorf("exportExempt names %s, which the erasure plan does not delete", table)
		}
		if strings.TrimSpace(reason) == "" {
			t.Errorf("exportExempt[%s] has no reason", table)
		}
	}
}

// An export query must read only this account and must not silently omit older
// rows once the account has more history than a fixed cap.
func TestEveryExportQueryIsCompleteAndScoped(t *testing.T) {
	t.Parallel()
	hasLimit := regexp.MustCompile(`\blimit\b`)
	for _, query := range plannedExportQueriesForTest(t) {
		lowered := strings.ToLower(query.SQL)
		if hasLimit.MatchString(lowered) {
			t.Errorf("export %q (%s) silently limits the result", query.Key, query.Table)
		}
		if !strings.Contains(query.SQL, "$1") {
			t.Errorf("export %q (%s) is not scoped to a profile", query.Key, query.Table)
		}
		if !strings.Contains(lowered, strings.ToLower(query.Table)) {
			t.Errorf("export %q reads a different table than it declares (%s)",
				query.Key, query.Table)
		}
	}
}

func TestStudioPreferencesExportOmitsAPIKey(t *testing.T) {
	for _, query := range plannedExportQueriesForTest(t) {
		if query.Key == "youtube_studio_preferences" {
			if strings.Contains(strings.ToLower(query.SQL), "ai_api_key") {
				t.Fatal("Studio API key must not appear in the account export")
			}
			return
		}
	}
	t.Fatal("Studio preferences export query is missing")
}

func TestAIApplyExportOmitsPasswords(t *testing.T) {
	requireJobsPlan(t)
	for _, query := range plannedExportQueriesForTest(t) {
		if query.Table != "jobs.jobtrace_ai_apply_settings" && query.Table != "jobs.jobtrace_site_accounts" {
			continue
		}
		if strings.Contains(strings.ToLower(query.SQL), "password_enc") || strings.Contains(query.SQL, "*") {
			t.Errorf("AI Apply export %q must not include encrypted passwords", query.Key)
		}
	}
}

func TestExportKeysAreUnique(t *testing.T) {
	t.Parallel()
	seen, tables := map[string]string{}, map[string]string{}
	for _, query := range plannedExportQueriesForTest(t) {
		if prior, ok := seen[query.Key]; ok {
			t.Errorf("export key %q is used by both %s and %s — one would overwrite the other",
				query.Key, prior, query.Table)
		}
		seen[query.Key] = query.Table
		// One table, one key: a second key repeats the same rows in the file.
		if prior, ok := tables[query.Table]; ok {
			t.Errorf("table %s is exported twice, as %q and %q", query.Table, prior, query.Key)
		}
		tables[query.Table] = query.Key
	}
	// The export merges these into a payload that already has these keys.
	for _, reserved := range []string{"account", "billing", "settings", "support_requests"} {
		if table, ok := seen[reserved]; ok {
			t.Errorf("export key %q (%s) collides with a top-level export field", reserved, table)
		}
	}
}

// Exporting a credential hands over the account it protects. This is a
// deny-list on the shape of the query, so a future addition that selects a
// token column fails here rather than in somebody's downloaded JSON.
func TestExportNeverReturnsCredentials(t *testing.T) {
	t.Parallel()
	forbidden := []string{
		"password_hash", "token_hash", "session_token", "manage_token",
		"guest_token", "openai_api_key", "_enc", "secret", "file_bytes",
	}
	for _, query := range plannedExportQueriesForTest(t) {
		lowered := strings.ToLower(query.SQL)
		selectClause := lowered
		if idx := strings.Index(lowered, " from "); idx > 0 {
			selectClause = lowered[:idx]
		}
		for _, bad := range forbidden {
			if strings.Contains(selectClause, bad) {
				t.Errorf("export %q (%s) selects %q", query.Key, query.Table, bad)
			}
		}
	}
}

// The bug this test exists for: the export queries it replaced selected
// `problem_progress.solved`, `problem_progress.score` and `bookmarks.title`,
// none of which the schema has ever had. Both queries therefore errored on every
// call, the caller discarded the error, and a portability request returned a
// 200 with no learn data in it — for as long as the endpoint has existed.
// Nothing was red, because nothing compared the SQL to the schema.
func TestExportQueriesSelectColumnsThatExist(t *testing.T) {
	t.Parallel()
	columns := schemaColumns(t)
	for _, query := range plannedExportQueriesForTest(t) {
		table := strings.ToLower(query.Table)
		have, ok := columns[table]
		if !ok {
			t.Errorf("export %q reads %s, which the migrations do not create", query.Key, table)
			continue
		}
		for _, column := range selectedColumns(query.SQL) {
			if !have[column] {
				t.Errorf("export %q selects %s.%s, which does not exist", query.Key, table, column)
			}
		}
	}
}

// selectedColumns pulls the bare column names out of a query's select list.
// Anything that is not a plain identifier (a literal, a call, an expression) is
// skipped — those cannot be checked against the schema and are not what this
// guard is for.
func selectedColumns(sql string) []string {
	lowered := strings.ToLower(sql)
	start := strings.Index(lowered, "select ")
	from := strings.Index(lowered, " from ")
	if start < 0 || from <= start {
		return nil
	}
	list := strings.ReplaceAll(sql[start+len("select "):from], "\n", " ")
	var out []string
	for _, part := range strings.Split(list, ",") {
		fields := strings.Fields(strings.TrimSpace(part))
		if len(fields) == 0 {
			continue
		}
		name := strings.ToLower(fields[0])
		if idx := strings.LastIndex(name, "."); idx >= 0 {
			name = name[idx+1:]
		}
		if !plainIdentifier.MatchString(name) {
			continue
		}
		out = append(out, name)
	}
	return out
}

var plainIdentifier = regexp.MustCompile(`^[a-z_][a-z_0-9]*$`)

var (
	columnPattern = regexp.MustCompile(`(?im)^\s*"?([a-z_0-9]+)"?\s+\S`)
	notAColumn    = regexp.MustCompile(`(?i)^\s*(primary|unique|constraint|foreign|check|exclude|like)\b`)
	alterTable    = regexp.MustCompile(`(?i)alter table (?:if exists )?([a-z_]+\.[a-z_0-9]+)\s+([^;]+);`)
	addColumn     = regexp.MustCompile(`(?i)\badd column (?:if not exists )?"?([a-z_0-9]+)"?`)
	dropColumn    = regexp.MustCompile(
		`(?i)alter table (?:if exists )?([a-z_]+\.[a-z_0-9]+)\s+drop column (?:if exists )?"?([a-z_0-9]+)"?`)
)

// schemaColumns replays the migrations to get each table's current columns.
func schemaColumns(t *testing.T) map[string]map[string]bool {
	t.Helper()
	var paths []string
	err := fs.WalkDir(db.Migrations, "migrations", func(path string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() || !strings.HasSuffix(d.Name(), ".sql") {
			return err
		}
		paths = append(paths, path)
		return nil
	})
	if err != nil {
		t.Fatalf("read migrations: %v", err)
	}
	sort.Strings(paths)

	out := map[string]map[string]bool{}
	for _, path := range paths {
		body, err := fs.ReadFile(db.Migrations, path)
		if err != nil {
			t.Fatalf("read %s: %v", path, err)
		}
		src := string(body)
		for _, table := range createTablePattern.FindAllStringSubmatch(src, -1) {
			key := strings.ToLower(table[1])
			if out[key] == nil {
				out[key] = map[string]bool{}
			}
			for _, line := range strings.Split(table[2], "\n") {
				if notAColumn.MatchString(line) {
					continue
				}
				if column := columnPattern.FindStringSubmatch(line); column != nil {
					out[key][strings.ToLower(column[1])] = true
				}
			}
		}
		for _, table := range alterTable.FindAllStringSubmatch(src, -1) {
			key := strings.ToLower(table[1])
			for _, added := range addColumn.FindAllStringSubmatch(table[2], -1) {
				if out[key] == nil {
					out[key] = map[string]bool{}
				}
				out[key][strings.ToLower(added[1])] = true
			}
		}
		for _, dropped := range dropColumn.FindAllStringSubmatch(src, -1) {
			if columns := out[strings.ToLower(dropped[1])]; columns != nil {
				delete(columns, strings.ToLower(dropped[2]))
			}
		}
		for _, move := range setSchemaPattern.FindAllStringSubmatch(src, -1) {
			oldTable := strings.ToLower(move[1])
			parts := strings.SplitN(oldTable, ".", 2)
			newTable := strings.ToLower(move[2]) + "." + parts[1]
			if columns := out[oldTable]; columns != nil {
				out[newTable] = columns
				delete(out, oldTable)
			}
		}
	}
	return out
}

// pgx decodes uuid and time columns into types with no JSON form of their own;
// the export must carry them as the text the account page shows.
func TestExportValueRendersUUIDAndTimeAsText(t *testing.T) {
	t.Parallel()
	id := [16]byte{0x12, 0x34, 0x56, 0x78, 0x9a, 0xbc, 0x4d, 0xef, 0x80, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07}
	raw, err := json.Marshal(map[string]any{
		"id":    exportValue(id),
		"quiet": exportValue(pgtype.Time{Microseconds: (22*3600 + 30*60) * 1_000_000, Valid: true}),
		"unset": exportValue(pgtype.Time{}),
		"text":  exportValue("kept"),
	})
	if err != nil {
		t.Fatal(err)
	}
	want := `{"id":"12345678-9abc-4def-8001-020304050607","quiet":"22:30:00","text":"kept","unset":null}`
	if string(raw) != want {
		t.Fatalf("export row = %s, want %s", raw, want)
	}
}

// Migration 236 drops the pad copy of linear_job once it is empty. Reading it
// unconditionally answered 500 to every export on such a database.
func TestExportSkipsLinearJobTablesTheDatabaseDoesNotHave(t *testing.T) {
	t.Parallel()
	requireJobsPlan(t)
	queries := plannedExportQueriesForTest(t)
	for _, query := range queries {
		if strings.HasPrefix(query.Table, "jobs.") && !query.Optional {
			t.Errorf("export %q reads %s, which migration 236 may have dropped; mark it Optional", query.Key, query.Table)
		}
	}
	keys := func(queries []privacy.ExportQuery) map[string]bool {
		out := map[string]bool{}
		for _, query := range queries {
			out[query.Key] = true
		}
		return out
	}
	without := keys(privacy.RunnableExportQueries(queries, map[string]struct{}{}))
	if without["resumes"] || without["job_applications"] || !without["learning_progress"] {
		t.Errorf("without linear_job the export runs %v", without)
	}
	with := keys(privacy.RunnableExportQueries(queries, map[string]struct{}{"jobs.resumes": {}}))
	if !with["resumes"] || with["cover_letters"] {
		t.Errorf("with only jobs.resumes the export runs %v", with)
	}
}

// A phone-only member's export held no sign-in number, linked Google address
// or wallet: auth_identities was exempt as "credentials" though it holds none.
func TestExportCarriesLinkedSignInsWithoutProviderSecrets(t *testing.T) {
	t.Parallel()
	if _, exempt := plannedExportExemptForTest(t)["identity.auth_identities"]; exempt {
		t.Fatal("auth_identities is still exempt from the export")
	}
	for _, query := range plannedExportQueriesForTest(t) {
		if query.Table != "identity.auth_identities" {
			continue
		}
		lowered := strings.ToLower(query.SQL)
		for _, want := range []string{"provider", "email", "phone_e164", "wallet_address"} {
			if !strings.Contains(lowered, want) {
				t.Errorf("sign-in export lacks %s: %s", want, query.SQL)
			}
		}
		if strings.Contains(lowered, "claims") || strings.Count(lowered, "provider_subject") != 1 ||
			!strings.Contains(lowered, "when provider = 'wallet' then provider_subject") {
			t.Errorf("sign-in export exposes claims or a non-wallet subject: %s", query.SQL)
		}
		return
	}
	t.Fatal("no export query reads identity.auth_identities")
}

// Purchases, refunds and grants survive erasure as financial records, yet the
// export returned only the plan and status; Art. 15 covers what is kept.
func TestExportCarriesRetainedBillingHistory(t *testing.T) {
	t.Parallel()
	want := map[string]bool{"billing.purchases": false, "billing.refunds": false, "billing.grants": false}
	for _, query := range plannedExportQueriesForTest(t) {
		if _, ok := want[query.Table]; ok {
			want[query.Table] = true
			if strings.Contains(strings.ToLower(query.SQL), "stripe") || strings.Contains(strings.ToLower(query.SQL), "note") {
				t.Errorf("billing export %q selects a Stripe id or operator note: %s", query.Key, query.SQL)
			}
		}
	}
	for table, found := range want {
		if !found {
			t.Errorf("no export query reads %s", table)
		}
	}
}

// A deleted résumé is held for 30 days so it can be restored (migration 442);
// what is kept is the member's, so the export carries it, marked deleted.
func TestExportCarriesDeletedResumesMarkedDeleted(t *testing.T) {
	t.Parallel()
	requireJobsPlan(t)
	for _, query := range plannedExportQueriesForTest(t) {
		if query.Key != "resumes" {
			continue
		}
		sql := strings.ToLower(query.SQL)
		if !slices.Contains(selectedColumns(query.SQL), "deleted_at") {
			t.Errorf("résumé export does not say which résumés are deleted: %s", query.SQL)
		}
		if strings.Contains(sql, "deleted_at is null") {
			t.Errorf("résumé export leaves out deleted résumés it still holds: %s", query.SQL)
		}
		return
	}
	t.Fatal("no résumé export query")
}

// Notes a coach wrote about a learner were export-exempt, so an access request
// (Art. 15) returned nothing a coach had recorded about the person. The export
// reads them on the learner's side only.
func TestExportCarriesCoachingNotesWrittenAboutTheLearner(t *testing.T) {
	t.Parallel()
	if _, exempt := plannedExportExemptForTest(t)["learn.learning_coaching_notes"]; exempt {
		t.Error("coaching notes are still export-exempt")
	}
	for _, query := range plannedExportQueriesForTest(t) {
		if query.Table != "learn.learning_coaching_notes" {
			continue
		}
		flat := strings.Join(strings.Fields(strings.ToLower(query.SQL)), " ")
		if !strings.Contains(flat, "where learner_profile_id = $1") || strings.Contains(flat, "educator_profile_id = $1") {
			t.Errorf("coaching notes export is not scoped to the learner: %s", query.SQL)
		}
		if !slices.Contains(selectedColumns(query.SQL), "body") {
			t.Errorf("coaching notes export leaves out what the coach wrote: %s", query.SQL)
		}
		return
	}
	t.Fatal("no export query reads learn.learning_coaching_notes")
}
