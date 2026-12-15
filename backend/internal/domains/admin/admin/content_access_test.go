package admin

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestContentAccessUpdateValidation(t *testing.T) {
	t.Parallel()
	longReason := strings.Repeat("é", maxContentAccessReason+1)
	cases := []struct {
		name string
		body string
		want string
	}{
		{"no reason", `{"problems":[{"problemId":"two-sum","isPro":true}]}`, "a reason is required"},
		{"blank reason", `{"problems":[{"problemId":"two-sum","isPro":true}],"reason":"   "}`, "a reason is required"},
		{"long reason", `{"problems":[{"problemId":"two-sum","isPro":true}],"reason":"` + longReason + `"}`, "reason is longer than 500"},
		{"empty", `{"reason":"tidy up"}`, "nothing to change"},
		{"empty lists", `{"courses":[],"problems":[],"reason":"tidy up"}`, "nothing to change"},
		{"unknown field", `{"problems":[{"problemId":"a","isPro":true}],"reason":"x","note":"hi"}`, `unknown field "note"`},
		{"unknown nested field", `{"problems":[{"problemId":"a","isPro":true,"preview":false}],"reason":"x"}`, `unknown field "preview"`},
		{"missing id", `{"problems":[{"problemId":" ","isPro":true}],"reason":"x"}`, "problemId is required"},
		{"missing isPro", `{"courses":[{"courseId":"arrays"}],"reason":"x"}`, "isPro is required"},
		{"duplicate", `{"problems":[{"problemId":"a","isPro":true},{"problemId":" a ","isPro":false}],"reason":"x"}`, "listed twice"},
		{"not json", `problems=a`, "invalid json"},
		{"two objects", `{"problems":[{"problemId":"a","isPro":true}],"reason":"x"}{}`, "one object expected"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, _, err := decodeContentAccessUpdate(strings.NewReader(tc.body))
			var inputErr *contentAccessInputError
			if !errors.As(err, &inputErr) {
				t.Fatalf("err = %v, want a contentAccessInputError", err)
			}
			if inputErr.status != http.StatusBadRequest {
				t.Errorf("status = %d, want 400", inputErr.status)
			}
			if !strings.Contains(inputErr.msg, tc.want) {
				t.Errorf("msg = %q, want it to mention %q", inputErr.msg, tc.want)
			}
		})
	}
}

// The whole-set modes replaced every paywall of a kind and deleted rows they
// never named (offer rows included). They must not come back as aliases.
func TestContentAccessUpdateRefusesTheRetiredBulkModes(t *testing.T) {
	t.Parallel()
	for _, field := range []string{"freeProblemIds", "proProblemIds", "freeCourseIds", "proCourseIds", "actions"} {
		body := `{"` + field + `":["two-sum"],"reason":"bulk"}`
		_, _, err := decodeContentAccessUpdate(strings.NewReader(body))
		var inputErr *contentAccessInputError
		if !errors.As(err, &inputErr) || !strings.Contains(inputErr.msg, `unknown field "`+field+`"`) {
			t.Errorf("%s: err = %v, want unknown field", field, err)
		}
	}
}

func TestContentAccessUpdateNormalizesChanges(t *testing.T) {
	t.Parallel()
	changes, reason, err := decodeContentAccessUpdate(strings.NewReader(`{
  "courses":[{"courseId":" arrays ","isPro":true}],
  "problems":[{"problemId":"two-sum","isPro":false},{"problemId":"three-sum","isPro":true}],
  "reason":"  Launch pricing  "}`))
	if err != nil {
		t.Fatal(err)
	}
	if reason != "Launch pricing" {
		t.Errorf("reason = %q", reason)
	}
	want := []contentAccessChange{
		{refType: "course", id: "arrays", isPro: true},
		{refType: "problem", id: "two-sum", isPro: false},
		{refType: "problem", id: "three-sum", isPro: true},
	}
	if len(changes) != len(want) {
		t.Fatalf("changes = %+v", changes)
	}
	for i := range want {
		if changes[i] != want[i] {
			t.Errorf("changes[%d] = %+v, want %+v", i, changes[i], want[i])
		}
	}
	// The same id may be both a course and a problem: they are different rows.
	if _, _, err := decodeContentAccessUpdate(strings.NewReader(
		`{"courses":[{"courseId":"x","isPro":true}],"problems":[{"problemId":"x","isPro":true}],"reason":"r"}`,
	)); err != nil {
		t.Errorf("course and problem sharing an id: %v", err)
	}
}

func TestContentAccessRowClassification(t *testing.T) {
	t.Parallel()
	cases := []struct {
		row      contentPaywallRow
		plan     bool
		wantKind string
		wantID   string
	}{
		{contentPaywallRow{entitlement: "premium_content", preview: true}, true, "", ""},
		// Pro OR the offer opens it: still sold separately, never toggled here.
		{contentPaywallRow{entitlement: "premium_content", offer: "graphs-pack"}, false, "offer", "graphs-pack"},
		{contentPaywallRow{offer: "graphs-pack"}, false, "offer", "graphs-pack"},
		{contentPaywallRow{entitlement: "interview_pack"}, false, "entitlement", "interview_pack"},
		{contentPaywallRow{}, false, "locked", ""},
	}
	for _, tc := range cases {
		if got := tc.row.isPlan(); got != tc.plan {
			t.Errorf("%+v isPlan = %v, want %v", tc.row, got, tc.plan)
		}
		req := tc.row.requirement()
		if tc.plan {
			if req != nil {
				t.Errorf("%+v requirement = %+v, want nil", tc.row, req)
			}
			continue
		}
		if req == nil || req.Kind != tc.wantKind || req.ID != tc.wantID {
			t.Errorf("%+v requirement = %+v, want %s %s", tc.row, req, tc.wantKind, tc.wantID)
		}
	}
}

// The view replays the live rule (internal/domains/learning/content proCourseWall): free-set
// membership on ANY placement opens every placement of the problem.
func TestContentAccessFreeSetOnOnePlacementOpensTheProblem(t *testing.T) {
	t.Parallel()
	problems := []contentAccessProblem{{
		ID: "shared-problem",
		Placements: []contentAccessPlacement{
			{ItemID: "free-item", CourseID: "course-a"},
			{ItemID: "paid-item", CourseID: "course-b"},
		},
	}}
	paywalls := map[paywallKey]contentPaywallRow{
		{"course", "course-a"}: {entitlement: contentAccessEntitlement},
		{"course", "course-b"}: {entitlement: contentAccessEntitlement},
	}
	applyContentAccessGates(problems, paywalls, func(pl contentAccessPlacement) bool {
		return pl.ItemID == "free-item"
	})
	p := problems[0]
	if !p.FreeSet || p.EffectivePro || len(p.InheritedFrom) != 0 {
		t.Fatalf("a free-set problem must stay free in every course: %+v", p)
	}
	if !p.Placements[0].FreeSet || p.Placements[1].FreeSet {
		t.Errorf("placement free-set flags = %+v, want only the curated one", p.Placements)
	}
}

// Legacy item and topic rows reach guests only, and an offer wall is a
// purchase members are not walled by: none of them makes a problem Pro for a
// signed-in Free member. An entitlement wall on the problem does.
func TestContentAccessCountsOnlyWallsThatReachMembers(t *testing.T) {
	t.Parallel()
	problems := []contentAccessProblem{
		{ID: "legacy", Placements: []contentAccessPlacement{{ItemID: "i1", CourseID: "c", TopicID: "t1"}}},
		{ID: "sold", Placements: []contentAccessPlacement{{ItemID: "i2", CourseID: "c"}}},
		{ID: "pack", Placements: []contentAccessPlacement{{ItemID: "i3", CourseID: "c"}}},
		{ID: "offer-course", Placements: []contentAccessPlacement{{ItemID: "i4", CourseID: "offer-c"}}},
	}
	paywalls := map[paywallKey]contentPaywallRow{
		{"item", "i1"}:        {entitlement: contentAccessEntitlement},
		{"topic", "t1"}:       {entitlement: contentAccessEntitlement},
		{"problem", "sold"}:   {offer: "single"},
		{"problem", "pack"}:   {entitlement: "interview_pack"},
		{"course", "offer-c"}: {offer: "course-pack"},
	}
	applyContentAccessGates(problems, paywalls, nil)
	want := map[string]bool{"legacy": false, "sold": false, "pack": true, "offer-course": false}
	for _, p := range problems {
		if p.EffectivePro != want[p.ID] {
			t.Errorf("%s effectivePro = %v, want %v", p.ID, p.EffectivePro, want[p.ID])
		}
	}
	if problems[0].Placements[0].Gate != "item" {
		t.Errorf("legacy item row not reported: %+v", problems[0].Placements[0])
	}
}

// A legacy item row on a placement must not hide the Pro course it sits in:
// the live rule (proCourseWall) never looks at item or topic rows.
func TestContentAccessProCourseCountsUnderALegacyItemRow(t *testing.T) {
	t.Parallel()
	problems := []contentAccessProblem{{
		ID:         "walled",
		Placements: []contentAccessPlacement{{ItemID: "i1", CourseID: "pro-c", TopicID: "t1"}},
	}}
	paywalls := map[paywallKey]contentPaywallRow{
		{"item", "i1"}:      {entitlement: contentAccessEntitlement},
		{"course", "pro-c"}: {entitlement: contentAccessEntitlement, preview: true},
	}
	applyContentAccessGates(problems, paywalls, nil)
	p := problems[0]
	if !p.EffectivePro || len(p.InheritedFrom) != 1 || p.InheritedFrom[0] != "pro-c" {
		t.Fatalf("Pro course hidden by a legacy item row: %+v", p)
	}
	if p.Placements[0].Gate != "item" {
		t.Errorf("legacy item row not reported: %+v", p.Placements[0])
	}
}

func TestContentAccessTotalsCountEachProblemOncePerCourse(t *testing.T) {
	t.Parallel()
	courses := []contentAccessCourse{{ID: "a", IsPro: true}, {ID: "b"}, {ID: "c", Requirement: &contentAccessRequirement{Kind: "offer", ID: "o"}}}
	index := map[string]int{"a": 0, "b": 1, "c": 2}
	problems := []contentAccessProblem{
		{ID: "p1", EffectivePro: true, Placements: []contentAccessPlacement{{CourseID: "a"}, {CourseID: "a"}, {CourseID: "b"}}},
		{ID: "p2", Placements: []contentAccessPlacement{{CourseID: "b"}}},
		{ID: "p3", EffectivePro: true, Placements: []contentAccessPlacement{{CourseID: "c"}}},
	}
	totals := contentAccessTotalsFor(courses, problems, index)
	// Course c is sold separately (an offer): not a Pro course for members.
	want := contentAccessTotals{Problems: 3, FreeProblems: 1, ProProblems: 2, Courses: 3, ProCourses: 1}
	if totals != want {
		t.Errorf("totals = %+v, want %+v", totals, want)
	}
	if courses[0].TotalProblems != 1 || courses[0].ProProblems != 1 {
		t.Errorf("course a = %+v", courses[0])
	}
	if courses[1].TotalProblems != 2 || courses[1].ProProblems != 1 {
		t.Errorf("course b = %+v", courses[1])
	}
}

func TestContentAccessIsOwnerOnly(t *testing.T) {
	t.Parallel()
	const okBody = `{"courses":[{"courseId":"arrays","isPro":true}],"reason":"grant probe"}`
	cases := []struct {
		name   string
		grants map[string]string
		method string
		body   string
		want   int
	}{
		{"catalog view reads", map[string]string{identitykit.ModuleBillingCatalog: identitykit.GrantView}, http.MethodGet, "", http.StatusForbidden},
		{"content view reads", map[string]string{identitykit.ModuleContent: identitykit.GrantView}, http.MethodGet, "", http.StatusForbidden},
		{"flags only cannot read", map[string]string{identitykit.ModuleFlags: identitykit.GrantManage}, http.MethodGet, "", http.StatusForbidden},
		{"catalog view cannot write", map[string]string{identitykit.ModuleBillingCatalog: identitykit.GrantView}, http.MethodPut, okBody, http.StatusForbidden},
		{"content view cannot write", map[string]string{identitykit.ModuleContent: identitykit.GrantView}, http.MethodPut, okBody, http.StatusForbidden},
		{"site config cannot write", map[string]string{identitykit.ModuleConfig: identitykit.GrantManage}, http.MethodPut, okBody, http.StatusForbidden},
		{"catalog manage writes", map[string]string{identitykit.ModuleBillingCatalog: identitykit.GrantManage}, http.MethodPut, okBody, http.StatusForbidden},
		{"content manage writes", map[string]string{identitykit.ModuleContent: identitykit.GrantManage}, http.MethodPut, okBody, http.StatusForbidden},
		{"validation follows the owner gate", map[string]string{identitykit.ModuleContent: identitykit.GrantManage}, http.MethodPut, `{"freeProblemIds":[]}`, http.StatusForbidden},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			mux := accessMux(identitykit.RoleAdmin, "staff@linearbits.com", tc.grants)
			req := httptest.NewRequest(tc.method, "/api/admin/learn/content-access", strings.NewReader(tc.body))
			req.Header.Set("Content-Type", "application/json")
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, req)
			if rec.Code != tc.want {
				t.Errorf("status = %d, want %d; body=%s", rec.Code, tc.want, rec.Body.String())
			}
		})
	}
}

func TestContentAccessAuditDocumentIsSortedAndCompact(t *testing.T) {
	t.Parallel()
	var doc contentAccessAudit
	doc.set("problem", "b", "pro")
	doc.set("problem", "a", "free")
	doc.set("course", "arrays", "pro")
	raw, err := json.Marshal(doc)
	if err != nil {
		t.Fatal(err)
	}
	if got := string(raw); got != `{"courses":{"arrays":"pro"},"problems":{"a":"free","b":"pro"}}` {
		t.Errorf("audit json = %s", got)
	}
}
