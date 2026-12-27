package admin

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgconn"
)

// TestResourceRegistryIntegrity guards the invariants the SQL builder relies on:
// declared PK/sort/searchable columns must exist as fields, and enum fields must
// be text. A violation here would produce broken or unsafe SQL at runtime.
func TestRoomsListProjectionKeepsPrimaryKey(t *testing.T) {
	def := adminResourceByName["rooms"]
	if def.PK != "code" {
		t.Fatalf("rooms pk=%q, want code", def.PK)
	}
	// Global heavyColumns includes "code" (solution blobs). That must not strip
	// rooms.code from the list projection or ORDER BY ... code fails with 42703.
	cols := def.projectCols(false)
	if !strings.Contains(cols, `"code"`) {
		t.Fatalf("rooms list projection omitted pk: %s", cols)
	}
	for _, f := range def.Fields {
		if f.Name == "code" && f.Heavy {
			t.Fatal("rooms.code must not be marked heavy")
		}
	}
}

func TestPrepareResourceImportRowsUsesOnlyWritableFields(t *testing.T) {
	def := adminResourceByName["tags"]
	def.Table = "learn.tags"
	query, args, err := prepareResourceInsert(def, map[string]json.RawMessage{
		"id": json.RawMessage(`"arrays"`),
	}, true)
	if err != nil {
		t.Fatalf("valid tag: %v", err)
	}
	if !strings.Contains(query, `insert into learn.tags`) || !strings.Contains(query, `"id"`) || len(args) != 1 {
		t.Fatalf("unexpected insert: %q, args=%v", query, args)
	}
	for _, row := range []map[string]json.RawMessage{
		{"id": json.RawMessage(`"arrays"`), "created_at": json.RawMessage(`"2026-01-01"`)},
		{"id": json.RawMessage(`"arrays"`), "not_a_column": json.RawMessage(`"x"`)},
	} {
		if _, _, err := prepareResourceInsert(def, row, true); err == nil {
			t.Fatalf("import accepted a forbidden column: %v", row)
		}
	}
}

func TestBulkImportAllowlistRequiresOperatorSuppliedKeys(t *testing.T) {
	for name := range bulkImportResources {
		def, ok := adminResourceByName[name]
		if !ok || !def.allowsBulkImport() {
			t.Errorf("%s is listed for import but has no required editable primary key", name)
		}
	}
	for _, name := range []string{"items", "solutions", "problems", "courses", "quiz_questions", "profiles"} {
		if adminResourceByName[name].allowsBulkImport() {
			t.Errorf("%s must use its domain editor, not bulk import", name)
		}
	}
}

func TestResourceCatalogJSONNeverNullsSlices(t *testing.T) {
	for _, d := range adminResourceList {
		meta := resourceMeta{resourceDef: d, CanCreate: true, CanEdit: true, CanDelete: true}
		raw, err := json.Marshal(meta)
		if err != nil {
			t.Fatalf("%s: marshal: %v", d.Name, err)
		}
		var got map[string]any
		if err := json.Unmarshal(raw, &got); err != nil {
			t.Fatalf("%s: unmarshal: %v", d.Name, err)
		}
		if got["searchable"] == nil {
			t.Errorf("%s: searchable marshaled as null", d.Name)
		}
		if got["fields"] == nil {
			t.Errorf("%s: fields marshaled as null", d.Name)
		}
	}
}

func TestResourceRegistryIntegrity(t *testing.T) {
	seen := map[string]bool{}
	externalResources := map[string]bool{
		"profiles": true, "interview_sessions": true, "interview_participants": true,
		"canvases": true, "calendly_event_types": true, "calendly_bookings": true,
		"calendly_availability_rules": true, "product_feedback": true,
		"site_config": true, "stripe_webhook_events": true, "plan_catalog": true,
		"admin_audit_log": true,
		"courses":         true, "topics": true, "story_regions": true, "problems": true,
		"items": true, "solutions": true, "tags": true, "quiz_questions": true,
		"quiz_choices": true, "tech_skill_categories": true, "tech_skills": true,
		"games": true, "achievements": true, "daily_challenges": true,
		"rooms": true, "matches": true, "prep_plans": true, "plan_templates": true,
		"plan_template_items": true, "problem_attempts": true, "study_events": true,
		"learning_daily_challenges": true, "problem_submissions": true,
		"problem_stats": true, "credentials": true,
	}
	for _, d := range adminResourceList {
		if d.Name == "" || (d.Table == "" && !externalResources[d.Name]) {
			t.Fatalf("resource with empty name or table: %+v", d)
		}
		if seen[d.Name] {
			t.Fatalf("duplicate resource name %q", d.Name)
		}
		seen[d.Name] = true
		if d.Table != "" && !strings.HasPrefix(d.Table, "identity.") &&
			!strings.HasPrefix(d.Table, "platform.") &&
			!strings.HasPrefix(d.Table, "billing.") &&
			!strings.HasPrefix(d.Table, "learn.") &&
			!strings.HasPrefix(d.Table, "jobs.") &&
			!strings.HasPrefix(d.Table, "collab.") &&
			!strings.HasPrefix(d.Table, "video.") &&
			!strings.HasPrefix(d.Table, "erp.") {
			t.Errorf("%s: table should be schema-qualified (v2 business schema), got %q", d.Name, d.Table)
		}
		if d.Perm == nil {
			t.Errorf("%s: nil Perm (would default silently)", d.Name)
		}
		if d.MutationMode != mutationGenericSafe && d.MutationMode != mutationDomainOnly && d.MutationMode != mutationReadOnly {
			t.Errorf("%s: invalid mutation mode %q", d.Name, d.MutationMode)
		}
		if d.ReadOnly && d.MutationMode != mutationReadOnly {
			t.Errorf("%s: read-only resource has mutation mode %q", d.Name, d.MutationMode)
		}

		names := map[string]bool{}
		for _, f := range d.Fields {
			if names[f.Name] {
				t.Errorf("%s: duplicate field %q", d.Name, f.Name)
			}
			names[f.Name] = true
			if len(f.Enum) > 0 && f.Type != ftText {
				t.Errorf("%s.%s: enum field must be text, got %s", d.Name, f.Name, f.Type)
			}
		}
		if d.hasKey() && !names[d.PK] {
			t.Errorf("%s: PK %q is not a declared field", d.Name, d.PK)
		}
		// Offset pagination needs a total order. Keyed resources get one from the
		// PK tiebreaker in sortExpr; keyless ones must declare OrderTiebreak or
		// their pages silently skip and duplicate rows on a tied sort column.
		if !d.hasKey() && len(d.OrderTiebreak) == 0 {
			t.Errorf("%s: keyless resource needs OrderTiebreak (unstable pagination)", d.Name)
		}
		for _, tb := range d.OrderTiebreak {
			f, ok := d.field(tb)
			if !ok {
				t.Errorf("%s: OrderTiebreak %q is not a declared field", d.Name, tb)
				continue
			}
			// Heavy columns are pruned from the list projection, so the outer
			// ORDER BY over the subquery cannot reference them (42703).
			if f.Heavy {
				t.Errorf("%s: OrderTiebreak %q is heavy and pruned from the list projection", d.Name, tb)
			}
		}
		if d.DefaultSort != "" && !names[d.DefaultSort] {
			t.Errorf("%s: DefaultSort %q is not a declared field", d.Name, d.DefaultSort)
		}
		for _, s := range d.Searchable {
			if !names[s] {
				t.Errorf("%s: searchable %q is not a declared field", d.Name, s)
			}
		}
	}
	if len(adminResourceList) != len(adminResourceByName) {
		t.Errorf("registry map size %d != list size %d", len(adminResourceByName), len(adminResourceList))
	}
}

// items.difficulty and problems.difficulty are independently editable with no
// trigger or constraint keeping them in sync — migration 181 one-time-repaired
// this exact drift, and the admin resource editor is the only place a future
// content edit could reintroduce it. Both fields must carry a Help hint
// pointing that out, since there is no other safeguard.
func TestDifficultyFieldsWarnAboutTheItemsProblemsCoupling(t *testing.T) {
	for _, name := range []string{"problems", "items"} {
		d, ok := adminResourceByName[name]
		if !ok {
			t.Fatalf("resource %q not registered", name)
		}
		f, ok := d.field("difficulty")
		if !ok {
			t.Fatalf("%s: no difficulty field", name)
		}
		if f.Help == "" {
			t.Errorf("%s.difficulty: no Help text warning about the items/problems coupling", name)
		}
	}
}

func TestDomainManagedResourcesRejectGenericMutation(t *testing.T) {
	for _, name := range []string{
		"profiles",
		"site_config",
		"calendly_event_types",
		"calendly_bookings",
		"calendly_availability_rules",
		"plan_catalog",
		"credit_pack_catalog",
	} {
		def := adminResourceByName[name]
		if def.MutationMode != mutationDomainOnly {
			t.Errorf("%s mutation mode=%q, want %q", name, def.MutationMode, mutationDomainOnly)
		}
		if def.allowsGenericMutation() {
			t.Errorf("%s unexpectedly allows generic mutation", name)
		}
	}
}

func TestProfilesRejectGenericWriteRoutes(t *testing.T) {
	mux := http.NewServeMux()
	NewHandler(nil, nil, nil, nil, billingAdminAuth{}).Register(mux)
	for _, test := range []struct {
		method string
		path   string
		body   string
	}{
		{http.MethodPost, "/api/admin/resources/profiles", `{}`},
		{http.MethodPatch, "/api/admin/resources/profiles/11111111-1111-4111-8111-111111111111", `{}`},
		{http.MethodDelete, "/api/admin/resources/profiles/11111111-1111-4111-8111-111111111111", ""},
		{http.MethodPost, "/api/admin/resources/profiles/bulk", `{"op":"delete","ids":["11111111-1111-4111-8111-111111111111"]}`},
		{http.MethodPost, "/api/admin/resources/profiles/bulk", `{"op":"create","rows":[{"email":"x@example.com"}]}`},
	} {
		recorder := httptest.NewRecorder()
		request := httptest.NewRequest(test.method, test.path, strings.NewReader(test.body))
		mux.ServeHTTP(recorder, request)
		if recorder.Code != http.StatusMethodNotAllowed {
			t.Errorf("%s %s status=%d, want 405: %s", test.method, test.path, recorder.Code, recorder.Body.String())
		}
	}
}

func TestBulkCreateChecksAllowlistAndRowsBeforeDatabaseAccess(t *testing.T) {
	mux := http.NewServeMux()
	NewHandler(nil, nil, nil, nil, billingAdminAuth{}).Register(mux)
	for _, test := range []struct {
		path   string
		body   string
		status int
	}{
		{"/api/admin/resources/rooms/bulk", `{"op":"create","rows":[{"code":"x"}]}`, http.StatusMethodNotAllowed},
		{"/api/admin/resources/items/bulk", `{"op":"create","rows":[{"id":"x"}]}`, http.StatusMethodNotAllowed},
		{"/api/admin/resources/solutions/bulk", `{"op":"create","rows":[{"problem_id":"x","code":"x"}]}`, http.StatusMethodNotAllowed},
		{"/api/admin/resources/tags/bulk", `{"op":"create","rows":[]}`, http.StatusBadRequest},
		{"/api/admin/resources/tags/bulk", `{"op":"create","rows":[{"id":"x","forbidden":"y"}]}`, http.StatusBadRequest},
		{"/api/admin/resources/tags/bulk", `{"op":"create","rows":[{"label":"Missing key"}]}`, http.StatusBadRequest},
	} {
		recorder := httptest.NewRecorder()
		request := httptest.NewRequest(http.MethodPost, test.path, strings.NewReader(test.body))
		mux.ServeHTTP(recorder, request)
		if recorder.Code != test.status {
			t.Errorf("%s status=%d, want %d: %s", test.path, recorder.Code, test.status, recorder.Body.String())
		}
	}
}

func TestDomainManagedResourceCreateIsRejectedBeforeDatabaseAccess(t *testing.T) {
	mux := http.NewServeMux()
	NewHandler(nil, nil, nil, nil, billingAdminAuth{}).Register(mux)
	recorder := httptest.NewRecorder()
	request := httptest.NewRequest(http.MethodPost, "/api/admin/resources/site_config",
		strings.NewReader(`{"key":"feature.test","value":true}`))
	mux.ServeHTTP(recorder, request)
	if recorder.Code != http.StatusMethodNotAllowed {
		t.Fatalf("status=%d body=%s, want 405", recorder.Code, recorder.Body.String())
	}
}

// TestSortExprKeylessResourceHasTotalOrder guards the keyless-pagination bug:
// problem_stats has no PK, so the PK tiebreaker branch never fires and its
// default sort (computed_at, shared by thousands of rows) left the order
// underdetermined — every OFFSET page, and every request of the console's export
// walk, could see a different arrangement of the tied rows.
func TestSortExprKeylessResourceHasTotalOrder(t *testing.T) {
	def := adminResourceByName["problem_stats"]
	if def.hasKey() {
		t.Skip("problem_stats gained a PK; the PK tiebreaker now covers it")
	}
	expr := def.sortExpr(httptest.NewRequest("GET", "/x", nil))
	for _, col := range []string{"problem_id", "language"} {
		if !strings.Contains(expr, quoteIdent(col)) {
			t.Errorf("keyless sort expr %q lacks natural-key tiebreaker %q", expr, col)
		}
	}
	// Sorting by a tiebreak column must not repeat it.
	byKey := def.sortExpr(httptest.NewRequest("GET", "/x?_sort=problem_id&_order=asc", nil))
	if strings.Count(byKey, quoteIdent("problem_id")) != 1 {
		t.Errorf("tiebreaker duplicated when sorting by it: %q", byKey)
	}
	if !strings.Contains(byKey, quoteIdent("language")) {
		t.Errorf("remaining key column dropped: %q", byKey)
	}
}

// TestSortExprCompositeKeyResourceIsListOnly guards the row-identity contract:
// session_id repeats once per participant, so exposing it as a single PK makes
// list rows collide and detail GETs return an arbitrary participant.
func TestSortExprCompositeKeyResourceIsListOnly(t *testing.T) {
	def := adminResourceByName["interview_participants"]
	if def.hasKey() {
		t.Errorf("interview_participants exposed ambiguous single-row key %q", def.PK)
	}
	expr := def.sortExpr(httptest.NewRequest("GET", "/x", nil))
	if !strings.Contains(expr, quoteIdent("profile_id")) {
		t.Errorf("sort expr %q lacks the second key column profile_id", expr)
	}
	if strings.Count(expr, quoteIdent("session_id")) != 1 {
		t.Errorf("session_id tiebreaker duplicated: %q", expr)
	}
}

func TestQuoteIdentReservedWord(t *testing.T) {
	if got := quoteIdent("group"); got != `"group"` {
		t.Errorf(`quoteIdent("group") = %s, want "group"`, got)
	}
	// Defensive: embedded quotes are doubled, never allowing an escape.
	if got := quoteIdent(`a"b`); got != `"a""b"` {
		t.Errorf("quoteIdent injection guard failed: %s", got)
	}
}

func TestSelectColsQuotesReservedWord(t *testing.T) {
	def, ok := adminResourceByName["courses"]
	if !ok {
		t.Fatal("courses resource missing")
	}
	cols := def.selectCols()
	if !strings.Contains(cols, `"group"`) {
		t.Errorf("selectCols should quote reserved word group: %s", cols)
	}
	if !strings.Contains(cols, `"id"`) {
		t.Errorf("selectCols should quote id: %s", cols)
	}
}

func TestBuildWhereSearch(t *testing.T) {
	def := adminResourceByName["profiles"]
	r := httptest.NewRequest("GET", "/x?q=alice&account_status=active", nil)
	args := []any{}
	where := def.buildWhere(r, &args)
	if !strings.Contains(where, "ilike $1") {
		t.Errorf("expected ilike clause, got %q", where)
	}
	if len(args) < 1 || args[0] != "%alice%" {
		t.Errorf("expected wildcard search arg, got %v", args)
	}
	// account_status is a declared field, so it becomes an exact filter.
	if !strings.Contains(where, `"account_status"`) {
		t.Errorf("expected account_status filter, got %q", where)
	}
}

// "contains" is literal in the explorer: a search for two_sum must not also
// match two-sum, and 100% must not match every row starting with 100.
func TestBuildWhereEscapesLikeWildcards(t *testing.T) {
	def := adminResourceByName["profiles"]
	r := httptest.NewRequest("GET", "/x?q=two_sum&email_like=100%25", nil)
	args := []any{}
	where := def.buildWhere(r, &args)
	if strings.Count(where, `escape '\'`) < 2 {
		t.Errorf("both ilike clauses need an escape clause, got %q", where)
	}
	want := map[any]bool{`%two\_sum%`: true, `%100\%%`: true}
	for _, a := range args {
		delete(want, a)
	}
	if len(want) != 0 {
		t.Errorf("escaped patterns missing %v from args %v", want, args)
	}
}

func TestBuildWhereIgnoresUnknownColumns(t *testing.T) {
	def := adminResourceByName["profiles"]
	r := httptest.NewRequest("GET", "/x?bogus_column=1;DROP", nil)
	args := []any{}
	where := def.buildWhere(r, &args)
	if strings.Contains(where, "bogus_column") {
		t.Errorf("unknown column must be ignored, got %q", where)
	}
	if where != "true" {
		t.Errorf("expected pass-through true, got %q", where)
	}
}

func TestPKPredicateCasts(t *testing.T) {
	cases := map[string]string{
		"profiles":         "::uuid", // uuid pk
		"courses":          "",       // text pk, no cast
		"daily_challenges": "::date", // date pk
		"admin_audit_log":  "::bigint",
	}
	for name, wantCast := range cases {
		def := adminResourceByName[name]
		args := []any{}
		pred := def.pkPredicate("x", &args)
		if wantCast == "" {
			if strings.Contains(pred, "::") {
				t.Errorf("%s: expected no cast, got %q", name, pred)
			}
		} else if !strings.HasSuffix(pred, wantCast) {
			t.Errorf("%s: expected suffix %q, got %q", name, wantCast, pred)
		}
		if len(args) != 1 || args[0] != "x" {
			t.Errorf("%s: expected one bound arg, got %v", name, args)
		}
	}
}

func TestBindValue(t *testing.T) {
	fText := resourceField{Name: "t", Type: ftText}
	if v, cast, err := bindValue(fText, json.RawMessage(`"hi"`)); err != nil || v != "hi" || cast != "" {
		t.Errorf("text: got %v %q %v", v, cast, err)
	}
	if v, _, err := bindValue(fText, json.RawMessage(`null`)); err != nil || v != nil {
		t.Errorf("text null: got %v %v", v, err)
	}

	fInt := resourceField{Name: "n", Type: ftInt}
	if v, _, err := bindValue(fInt, json.RawMessage(`42`)); err != nil || v.(int64) != 42 {
		t.Errorf("int: got %v %v", v, err)
	}

	fBool := resourceField{Name: "b", Type: ftBool}
	if v, _, err := bindValue(fBool, json.RawMessage(`true`)); err != nil || v.(bool) != true {
		t.Errorf("bool: got %v %v", v, err)
	}

	fUUID := resourceField{Name: "u", Type: ftUUID}
	if _, cast, err := bindValue(fUUID, json.RawMessage(`"abc"`)); err != nil || cast != "::uuid" {
		t.Errorf("uuid: cast %q err %v", cast, err)
	}
	if v, cast, err := bindValue(fUUID, json.RawMessage(`""`)); err != nil || v != nil || cast != "::uuid" {
		t.Errorf("uuid empty should be null cast: %v %q %v", v, cast, err)
	}
	for _, typ := range []fieldType{ftUUID, ftTime, ftDate} {
		f := resourceField{Name: "x", Type: typ}
		if _, _, err := bindValue(f, json.RawMessage(`123`)); err == nil {
			t.Errorf("%v: a non-string value must be rejected, not stored as NULL", typ)
		}
	}

	fJSON := resourceField{Name: "j", Type: ftJSON}
	if v, cast, err := bindValue(fJSON, json.RawMessage(`{"a":1}`)); err != nil || cast != "::jsonb" || v.(string) != `{"a":1}` {
		t.Errorf("jsonb: %v %q %v", v, cast, err)
	}
	if _, _, err := bindValue(fJSON, json.RawMessage(`{bad`)); err == nil {
		t.Error("jsonb should reject invalid JSON")
	}

	fArr := resourceField{Name: "a", Type: ftArray}
	v, _, err := bindValue(fArr, json.RawMessage(`["x","y"]`))
	if err != nil {
		t.Fatalf("array: %v", err)
	}
	if arr, ok := v.([]string); !ok || len(arr) != 2 || arr[0] != "x" {
		t.Errorf("array: got %v", v)
	}
}

func TestResourceMutationProfileID(t *testing.T) {
	raw := json.RawMessage(`{"profile_id":"owner-1","title":"x"}`)
	if got := resourceMutationProfileID(raw); got != "owner-1" {
		t.Fatalf("profile_id = %q", got)
	}
	if got := resourceMutationProfileID(json.RawMessage(`{"title":"x"}`)); got != "" {
		t.Fatalf("unrelated row should not invalidate, got %q", got)
	}
}

func TestValidateEnum(t *testing.T) {
	f := resourceField{Name: "status", Type: ftText, Enum: []string{"active", "gone"}}
	if err := validateEnum(f, json.RawMessage(`"active"`)); err != nil {
		t.Errorf("valid enum rejected: %v", err)
	}
	if err := validateEnum(f, json.RawMessage(`"nope"`)); err == nil {
		t.Error("invalid enum accepted")
	}
}

// TestSQLUserErrorNamesForeignKeyDirection: a delete refused because another
// table still points at the row used to read "referenced row does not exist" —
// the opposite of what happened, sent to an operator deciding what to do next.
func TestSQLUserErrorNamesForeignKeyDirection(t *testing.T) {
	deleteRefused := errors.New(`ERROR: update or delete on table "courses" violates foreign key constraint "items_course_id_fkey" on table "items" (SQLSTATE 23503)`)
	if got := sqlUserError(deleteRefused); got != "another record still references this row" {
		t.Errorf("delete of a referenced row: got %q", got)
	}
	insertMissing := errors.New(`ERROR: insert or update on table "items" violates foreign key constraint "items_course_id_fkey" (SQLSTATE 23503)`)
	if got := sqlUserError(insertMissing); got != "referenced row does not exist" {
		t.Errorf("insert with a dangling reference: got %q", got)
	}
}

type recordingRowExec struct{ sql []string }

func (r *recordingRowExec) Exec(_ context.Context, sql string, _ ...any) (pgconn.CommandTag, error) {
	r.sql = append(r.sql, sql)
	return pgconn.NewCommandTag("DELETE 1"), nil
}

// TestBulkDeleteKeepsTheRowScope: a resource's RowFilter bounds every read, and a
// write that ignores it reaches rows the explorer never showed.
func TestBulkDeleteKeepsTheRowScope(t *testing.T) {
	def := adminResourceByName["site_config"]
	if def.RowFilter == "" {
		t.Fatal("site_config is expected to carry a row filter")
	}
	exec := &recordingRowExec{}
	if _, err := def.deleteRows(context.Background(), exec, []string{"siteLayout"}); err != nil {
		t.Fatalf("deleteRows: %v", err)
	}
	if len(exec.sql) != 1 || !strings.Contains(exec.sql[0], def.rowScope()) {
		t.Errorf("delete must carry the row scope %q, got %v", def.rowScope(), exec.sql)
	}
}

// The allowed admin domains are owner-only, but a domain change snapshots the
// list into admin_audit_log before/after, which every Database viewer could
// read in the explorer. The audit resource leaves those rows out.
func TestAuditLogResourceHidesAdminDomainSnapshots(t *testing.T) {
	def := adminResourceByName["admin_audit_log"]
	if !strings.Contains(def.rowScope(), `<> 'admin_access'`) {
		t.Fatalf("admin_audit_log row scope = %q, want admin_access rows excluded", def.rowScope())
	}
}
