package learning

import (
	"context"
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// This file pins the `memory_rooms` release policy over EVERY route on the
// memory-room surface, not just the one that happened to be gated. Two tables
// split the surface between them:
//
//   - memoryRoomClosedRoutes — routes that MUST answer the release refusal
//     (503 + Retry-After: 60, no write) while the flag is off.
//   - memoryRoomOpenRoutes — routes that MUST stay reachable while the flag is
//     off, each with the reason it survives.
//
// Every registered memory-room route has to appear in exactly one of them, and
// the tables are checked against the patterns parsed out of the package's own
// source, so a sixth learner route cannot ship without a recorded decision.
// The predecessor of this test asserted the single route that was gated, which
// is exactly why the four siblings stayed ungated for as long as they did.
//
// The policy itself, and the reason for each row, lives next to
// registerMemoryRoomChoiceRoutes in memory_rooms_api.go. Keep them in step.

// memoryRoomSurfaceRouteCount pins the size of the surface, so adding or
// deleting a memory-room route breaks here rather than in production.
const memoryRoomSurfaceRouteCount = 16

const (
	memoryRoomTestItemID = "two-sum-sorted"
	memoryRoomTestRoomID = "problem"
	// A real, past instant: the choices handler rejects a zero or future
	// chosenAt, so a bodyless push would 400 before it proved anything.
	memoryRoomTestChosenAt = "2026-01-01T00:00:00Z"
)

// memoryRoomProof asserts that a route reached real handler behaviour — a
// status the handler itself chose plus, for writes, the store effect that
// proves the work happened. "not 503" is not evidence: under a store that
// answers nothing, every route errors and a purely negative assertion passes
// while nothing is reachable.
type memoryRoomProof func(t *testing.T, rec *httptest.ResponseRecorder, store *memoryRoomReleaseStore)

func memoryRoomOK(want ...string) memoryRoomProof {
	return func(t *testing.T, rec *httptest.ResponseRecorder, _ *memoryRoomReleaseStore) {
		t.Helper()
		if rec.Code != http.StatusOK {
			t.Fatalf("status = %d, want 200; body = %s", rec.Code, rec.Body.String())
		}
		for _, sub := range want {
			if !strings.Contains(rec.Body.String(), sub) {
				t.Fatalf("body %s does not contain %q — the route answered 200 without doing the work",
					rec.Body.String(), sub)
			}
		}
	}
}

func memoryRoomOKWithStore(
	want []string,
	check func(t *testing.T, store *memoryRoomReleaseStore),
) memoryRoomProof {
	return func(t *testing.T, rec *httptest.ResponseRecorder, store *memoryRoomReleaseStore) {
		t.Helper()
		memoryRoomOK(want...)(t, rec, store)
		check(t, store)
	}
}

type memoryRoomReleaseRoute struct {
	// reason records why the route is closed (kill switch) or open (allow-list).
	reason string
	// body and query build a request the handler will accept, so a 200 means the
	// gate let it through rather than validation rejecting it early.
	body  string
	query string
	proof memoryRoomProof
}

// memoryRoomClosedRoutes is the kill switch: flipping `memory_rooms` off must
// take the whole learner-facing surface down — reads included. This is a
// content surface, not a booking funnel: the reason an operator reaches for
// this switch is bad or leaked room art, and a read that keeps serving it
// defeats the switch entirely. failureMode is a separate question (config
// unread) and is "open" so an outage does not impersonate this takedown.
var memoryRoomClosedRoutes = map[string]memoryRoomReleaseRoute{
	"GET /api/learn/memory-rooms/{itemId}": {
		reason: "room content: the spec, summary and lexicon a room is decoded from",
		proof:  memoryRoomOK(`"itemId":"two-sum-sorted"`, `"referencedLexicon"`),
	},
	"GET /api/learn/depth-rooms/{itemId}": {
		reason: "room content: the Pro depth rooms' doors, turns, code, facts and probes",
		proof:  memoryRoomOK(`"primary"`, `"depthScene"`),
	},
	"GET /api/memory-room-overrides": {
		reason: "room content: the published-room manifest every visitor boots with, " +
			"unauthenticated and proxy-cached — the widest read on the surface",
		proof: memoryRoomOK(`"roomId":"problem"`),
	},
	"GET /api/memory-room-annotations": {
		reason: "room content: the measured dot placements on each published plate, " +
			"unauthenticated and proxy-cached",
		proof: memoryRoomOK(`"assetKey"`),
	},
	// The two choice routes are the judgement call on this surface: they carry a
	// learner's own picks, not room art. They close anyway. A pick is which
	// PAINTING an item shows — it is a selection over the content the switch
	// takes down, it is read and written by no surface other than the rooms
	// pages, and the client loses nothing when it is refused: pull failure keeps
	// the local mirror (store/persistence/memoryRoomChoices.ts returns null and
	// leaves state alone) and a 503 push is classified retryable by
	// lib/network/syncResult.ts, so the unpushed picks land when the flag comes
	// back. Leaving them open would keep half the surface live for a feature the
	// operator has switched off.
	"GET /api/memory-room-choices": {
		reason: "learner's room picks: a selection over content that is down, and no other surface reads it",
		proof:  memoryRoomOK(`"roomId":"problem"`),
	},
	"PUT /api/memory-room-choices": {
		reason: "write into a switched-off surface; a 503 is retryable, so nothing is lost",
		body: `{"choices":[{"itemId":"` + memoryRoomTestItemID + `","roomId":"` +
			memoryRoomTestRoomID + `","chosenAt":"` + memoryRoomTestChosenAt + `"}]}`,
		proof: memoryRoomOKWithStore([]string{`"roomId":"problem"`},
			func(t *testing.T, s *memoryRoomReleaseStore) {
				t.Helper()
				if s.choiceUpserts != 1 {
					t.Fatalf("UpsertMemoryRoomChoices calls = %d, want 1", s.choiceUpserts)
				}
			}),
	},
	// Study state follows the choice routes for the same reason: it is state
	// ABOUT the rooms that nothing outside them reads, a refused pull keeps the
	// device's copy, and a 503 push is retryable.
	"GET /api/learning/memory-room-study": {
		reason: "learner's room notes, recall log and drill scores: state about content that is down",
		proof:  memoryRoomOK(`"notes"`, `"recall"`, `"drills"`, `"body":"Ledger remembers the gap."`),
	},
	"PUT /api/learning/memory-room-study": {
		reason: "write into a switched-off surface; a 503 is retryable, so nothing is lost",
		body: `{"notes":[{"itemId":"` + memoryRoomTestItemID + `","body":"Ledger remembers the gap.",` +
			`"updatedAt":"` + memoryRoomTestChosenAt + `"}],"recall":[],"drills":[]}`,
		proof: memoryRoomOKWithStore([]string{`"applied"`, `"notes":1`},
			func(t *testing.T, s *memoryRoomReleaseStore) {
				t.Helper()
				if s.studyUpserts != 1 {
					t.Fatalf("UpsertMemoryRoomStudy calls = %d, want 1", s.studyUpserts)
				}
			}),
	},
}

// memoryRoomOpenRoutes is the other half of the same policy. Every one of them
// is the operator's own desk, behind CanEditContent, and none of them can reach
// a learner while the flag is off — every learner route above is closed, so
// these write into a store nothing serves. Closing them would take away the
// review desk an operator uses to unpublish the bad plate and get the surface
// back, which is the same de-escalation carve-out internal/calendly keeps.
var memoryRoomOpenRoutes = map[string]memoryRoomReleaseRoute{
	"GET /api/admin/memory-rooms": {
		reason: "operator read: the review desk has to see the rooms it is being asked to take down",
		proof:  memoryRoomOK(`"overrides"`, `"roomId":"problem"`),
	},
	"PUT /api/admin/memory-rooms/{itemId}": {
		reason: "de-escalation: unpublish/reorder a gallery; unreachable by learners while closed",
		body: `{"rooms":[{"roomId":"` + memoryRoomTestRoomID +
			`","publishStatus":"unpublished","isDefault":false,"expectedVersion":0}],` +
			`"reason":"takedown"}`,
		proof: memoryRoomOKWithStore([]string{`"roomId":"problem"`},
			func(t *testing.T, s *memoryRoomReleaseStore) {
				t.Helper()
				if s.overridePuts != 1 {
					t.Fatalf("PutMemoryRoomOverrides calls = %d, want 1", s.overridePuts)
				}
			}),
	},
	"POST /api/admin/memory-rooms/{itemId}/{roomId}/status": {
		reason: "de-escalation: the single-room unpublish the kill switch is the blunt version of",
		body:   `{"publishStatus":"unpublished","reason":"takedown","expectedVersion":0}`,
		proof: memoryRoomOKWithStore([]string{`"publishStatus":"unpublished"`},
			func(t *testing.T, s *memoryRoomReleaseStore) {
				t.Helper()
				if s.overrideStatuses != 1 {
					t.Fatalf("SetMemoryRoomPublishStatus calls = %d, want 1", s.overrideStatuses)
				}
			}),
	},
	"POST /api/admin/memory-rooms/{itemId}/{roomId}/default": {
		reason: "operator moves the platform default off a bad plate; unreachable by learners while closed",
		body:   `{"reason":"takedown","expectedVersion":0}`,
		proof: memoryRoomOKWithStore([]string{`"overrides"`, `"isDefault":true`},
			func(t *testing.T, s *memoryRoomReleaseStore) {
				t.Helper()
				if s.overrideDefaults != 1 {
					t.Fatalf("SetDefaultMemoryRoom calls = %d, want 1", s.overrideDefaults)
				}
			}),
	},
	"DELETE /api/admin/memory-rooms/{itemId}": {
		reason: "operator reset of display overrides; touches no learner data",
		body:   `{"reason":"takedown","expectedVersions":{}}`,
		proof: memoryRoomOKWithStore([]string{`"ok":true`},
			func(t *testing.T, s *memoryRoomReleaseStore) {
				t.Helper()
				if s.overrideDeletes != 1 {
					t.Fatalf("DeleteMemoryRoomOverrides calls = %d, want 1", s.overrideDeletes)
				}
			}),
	},
	"GET /api/admin/memory-rooms/annotations": {
		reason: "operator read: a CAS write needs the current version, and only this route carries it",
		proof:  memoryRoomOK(`"annotations"`, `"version"`),
	},
	"PUT /api/admin/memory-rooms/{itemId}/{roomId}/annotations": {
		reason: "operator dot placement; unreachable by learners while closed",
		body: `{"assetKey":"` + memoryRoomTestPlate + `",` +
			`"placements":[{"factId":"anchor","x":12.5,"y":34}],"specGrammar":"v2.0",` +
			`"plateAligned":false,"note":null,"reason":"placed the anchor dot","expectedVersion":0}`,
		proof: memoryRoomOKWithStore([]string{`"assetKey"`},
			func(t *testing.T, s *memoryRoomReleaseStore) {
				t.Helper()
				if s.annotationPuts != 1 {
					t.Fatalf("PutMemoryRoomAnnotation calls = %d, want 1", s.annotationPuts)
				}
			}),
	},
	"DELETE /api/admin/memory-rooms/{itemId}/{roomId}/annotations": {
		reason: "operator clear of dot placements; the reason is audited either way",
		query:  "reason=clearing+a+misplaced+dot",
		proof: memoryRoomOKWithStore([]string{`"ok":true`},
			func(t *testing.T, s *memoryRoomReleaseStore) {
				t.Helper()
				if s.annotationDeletes != 1 {
					t.Fatalf("DeleteMemoryRoomAnnotations calls = %d, want 1", s.annotationDeletes)
				}
			}),
	},
}

var memoryRoomWildcardRE = regexp.MustCompile(`\{[^}]*\}`)

// registeredMemoryRoomRoutes reads the patterns straight out of the package's
// own source rather than trusting a hand-copied list, which is the thing that
// drifts. It walks every non-test file, not only the three that mount
// memory-room routes today, so a new sibling file cannot join unnoticed.
//
// It refuses to guess: a registration whose pattern is not a string literal
// fails loudly instead of contributing nothing, because silent under-discovery
// is the exact failure this file exists to prevent.
func registeredMemoryRoomRoutes(t *testing.T) []string {
	t.Helper()
	entries, err := os.ReadDir(".")
	if err != nil {
		t.Fatalf("read package dir: %v", err)
	}
	var routes []string
	for _, entry := range entries {
		name := entry.Name()
		if entry.IsDir() || !strings.HasSuffix(name, ".go") || strings.HasSuffix(name, "_test.go") {
			continue
		}
		fset := token.NewFileSet()
		file, err := parser.ParseFile(fset, filepath.Clean(name), nil, 0)
		if err != nil {
			t.Fatalf("parse %s: %v", name, err)
		}
		ast.Inspect(file, func(n ast.Node) bool {
			call, ok := n.(*ast.CallExpr)
			if !ok {
				return true
			}
			sel, ok := call.Fun.(*ast.SelectorExpr)
			if !ok || (sel.Sel.Name != "HandleFunc" && sel.Sel.Name != "Handle") {
				return true
			}
			if len(call.Args) == 0 {
				t.Fatalf("%s: %s called with no pattern", name, sel.Sel.Name)
			}
			lit, ok := call.Args[0].(*ast.BasicLit)
			if !ok || lit.Kind != token.STRING {
				t.Fatalf("%s: a route is registered with a non-literal pattern; this table cannot see it",
					name)
			}
			pattern, err := strconv.Unquote(lit.Value)
			if err != nil {
				t.Fatalf("%s: unquote %s: %v", name, lit.Value, err)
			}
			if strings.Contains(pattern, "memory-room") || strings.Contains(pattern, "/depth-rooms/") {
				routes = append(routes, pattern)
			}
			return true
		})
	}
	if len(routes) == 0 {
		t.Fatal("no memory-room routes parsed out of the package — the parser, not the handler, is broken")
	}
	return routes
}

// memoryRoomConcreteRoute turns "PUT /api/admin/memory-rooms/{itemId}" into a
// method and a real path the mux will match.
func memoryRoomConcreteRoute(pattern, query string) (method, path string) {
	method, path, ok := strings.Cut(pattern, " ")
	if !ok {
		method, path = http.MethodGet, pattern
	}
	path = memoryRoomWildcardRE.ReplaceAllStringFunc(path, func(w string) string {
		switch w {
		case "{itemId}":
			return memoryRoomTestItemID
		case "{roomId}":
			return memoryRoomTestRoomID
		default:
			return "x"
		}
	})
	if query != "" {
		path += "?" + query
	}
	return method, path
}

// isMemoryRoomReleaseRefusal recognises the release refusal specifically, so an
// unrelated 503 (a missing store, say) is never mistaken for the gate firing —
// or for it not firing.
func isMemoryRoomReleaseRefusal(rec *httptest.ResponseRecorder) bool {
	return rec.Code == http.StatusServiceUnavailable &&
		rec.Header().Get("Retry-After") == "60" &&
		strings.Contains(rec.Body.String(), "feature temporarily unavailable")
}

// memoryRoomReleaseStore answers every memory-room route with a real row and
// counts every mutation, so the tests can assert both that a closed route wrote
// nothing and that an open route actually did its work. Any Store method it
// does not implement nil-panics through the embedded interface, which is the
// point: an unexpected code path is louder than a satisfied stub.
type memoryRoomReleaseStore struct {
	coachingTestStore
	choiceUpserts     int
	studyUpserts      int
	overridePuts      int
	overrideStatuses  int
	overrideDefaults  int
	overrideDeletes   int
	annotationPuts    int
	annotationDeletes int
}

// writes counts every mutation the store was asked to perform, of any kind. A
// closed route must leave this at zero: a status-only assertion would still
// pass if the refusal were written AFTER the write.
func (s *memoryRoomReleaseStore) writes() int {
	return s.choiceUpserts + s.studyUpserts + s.overridePuts + s.overrideStatuses +
		s.overrideDefaults + s.overrideDeletes + s.annotationPuts + s.annotationDeletes
}

// writeSummary names the writes that landed, so a failure says which mutation
// escaped the gate rather than only how many did.
func (s *memoryRoomReleaseStore) writeSummary() string {
	parts := []string{}
	for _, w := range []struct {
		name string
		n    int
	}{
		{"choice-upsert", s.choiceUpserts}, {"study-upsert", s.studyUpserts},
		{"override-put", s.overridePuts},
		{"override-status", s.overrideStatuses}, {"override-default", s.overrideDefaults},
		{"override-delete", s.overrideDeletes},
		{"annotation-put", s.annotationPuts}, {"annotation-delete", s.annotationDeletes},
	} {
		if w.n > 0 {
			parts = append(parts, fmt.Sprintf("%s=%d", w.name, w.n))
		}
	}
	return strings.Join(parts, " ")
}

func (s *memoryRoomReleaseStore) ListMemoryRoomChoices(
	context.Context, string, int,
) ([]MemoryRoomChoiceDTO, error) {
	return []MemoryRoomChoiceDTO{{ItemID: memoryRoomTestItemID, RoomID: memoryRoomTestRoomID}}, nil
}

func (s *memoryRoomReleaseStore) UpsertMemoryRoomChoices(
	_ context.Context, _ string, choices []MemoryRoomChoiceDTO,
) ([]MemoryRoomChoiceDTO, error) {
	s.choiceUpserts++
	return choices, nil
}

func (s *memoryRoomReleaseStore) ListMemoryRoomStudy(
	context.Context, string,
) (MemoryRoomStudyDTO, error) {
	return MemoryRoomStudyDTO{Notes: []MemoryRoomStudyNoteDTO{{
		ItemID: memoryRoomTestItemID, Body: "Ledger remembers the gap.",
	}}}, nil
}

func (s *memoryRoomReleaseStore) UpsertMemoryRoomStudy(
	context.Context, string, MemoryRoomStudyDTO,
) error {
	s.studyUpserts++
	return nil
}

func (s *memoryRoomReleaseStore) ListMemoryRoomOverrides(
	context.Context,
) ([]memoryRoomOverrideRow, error) {
	return []memoryRoomOverrideRow{{
		ItemID: memoryRoomTestItemID, RoomID: memoryRoomTestRoomID,
		PublishStatus: memoryRoomPublished, Version: 1,
	}}, nil
}

func (s *memoryRoomReleaseStore) PutMemoryRoomOverrides(
	_ context.Context, itemID string, rooms []memoryRoomOverrideWrite, _ memoryRoomAuditContext,
) ([]memoryRoomOverrideRow, error) {
	s.overridePuts++
	out := make([]memoryRoomOverrideRow, 0, len(rooms))
	for _, room := range rooms {
		out = append(out, memoryRoomOverrideRow{
			ItemID: itemID, RoomID: room.RoomID, PublishStatus: room.PublishStatus,
			Hidden: memoryRoomHiddenFor(room.PublishStatus), Version: room.ExpectedVersion + 1,
		})
	}
	return out, nil
}

func (s *memoryRoomReleaseStore) SetMemoryRoomPublishStatus(
	_ context.Context, itemID, roomID string, req memoryRoomStatusRequest, _ memoryRoomAuditContext,
) (memoryRoomOverrideRow, error) {
	s.overrideStatuses++
	return memoryRoomOverrideRow{
		ItemID: itemID, RoomID: roomID, PublishStatus: req.PublishStatus,
		Hidden: memoryRoomHiddenFor(req.PublishStatus), Version: req.ExpectedVersion + 1,
	}, nil
}

func (s *memoryRoomReleaseStore) SetDefaultMemoryRoom(
	_ context.Context, itemID, roomID string, _ int64, _ memoryRoomAuditContext,
) ([]memoryRoomOverrideRow, error) {
	s.overrideDefaults++
	return []memoryRoomOverrideRow{{
		ItemID: itemID, RoomID: roomID, PublishStatus: memoryRoomPublished, IsDefault: true, Version: 1,
	}}, nil
}

func (s *memoryRoomReleaseStore) DeleteMemoryRoomOverrides(
	context.Context, string, map[string]int64, memoryRoomAuditContext,
) error {
	s.overrideDeletes++
	return nil
}

func (s *memoryRoomReleaseStore) ListMemoryRoomAnnotations(
	context.Context,
) ([]memoryRoomAnnotationRow, error) {
	return []memoryRoomAnnotationRow{{
		ItemID: memoryRoomTestItemID, RoomID: memoryRoomTestRoomID,
		AssetKey: memoryRoomTestPlate, SpecGrammar: "v2.0", Version: 3,
	}}, nil
}

func (s *memoryRoomReleaseStore) ListAllMemoryRoomAnnotations(
	context.Context,
) ([]memoryRoomAnnotationRow, error) {
	return s.ListMemoryRoomAnnotations(context.Background())
}

func (s *memoryRoomReleaseStore) PutMemoryRoomAnnotation(
	_ context.Context, itemID, roomID string, req memoryRoomAnnotationWrite, _ memoryRoomAuditContext,
) (memoryRoomAnnotationRow, error) {
	s.annotationPuts++
	return memoryRoomAnnotationRow{
		ItemID: itemID, RoomID: roomID, AssetKey: req.AssetKey,
		Placements: req.Placements, SpecGrammar: req.SpecGrammar,
		Version: req.ExpectedVersion + 1,
	}, nil
}

func (s *memoryRoomReleaseStore) DeleteMemoryRoomAnnotations(
	context.Context, string, string, memoryRoomAuditContext,
) error {
	s.annotationDeletes++
	return nil
}

// memoryRoomReleaseHandler is one signed-in operator who is also an entitled
// learner, over a real store: an open route is let through by the release check
// and then reaches real handler behaviour rather than merely failing later for
// an unrelated reason. The operator is an admin with the content grant, the
// tier every in-page control (the default-room pin among them) accepts. The
// entitlement engine is the live problem_scenes paywall, deliberately kept in
// the picture so this test would notice if gating the surface had swallowed it.
func memoryRoomReleaseHandler(roomsOn bool) (*Handler, *memoryRoomReleaseStore) {
	store := &memoryRoomReleaseStore{}
	h := NewHandler(store, coachingTestAuth{profile: &identitykit.Profile{
		ID: "22222222-2222-4222-8222-222222222222", Email: "content-admin@example.com",
		AdminRole: identitykit.RoleAdmin, AdminModules: map[string]string{identitykit.ModuleContent: identitykit.GrantManage},
		PlanID: "pro", SubscriptionStatus: "active",
	}})
	h.SetFeatureGate(featureflags.StaticGate{featureflags.MemoryRooms: roomsOn})
	h.SetEntitlementEngine(entitlement.NewMemoryEngine(nil, []entitlement.GrantRule{{
		SourceKind: entitlement.RuleSourcePlan, SourceID: "pro",
		EntitlementKey: entitlementkit.FlagProblemScenes,
	}}, map[string]entitlement.EntitlementDef{
		entitlementkit.FlagProblemScenes: {Key: entitlementkit.FlagProblemScenes, Kind: "flag"},
	}))
	return h, store
}

func memoryRoomReleaseRouteEntry(pattern string) (memoryRoomReleaseRoute, bool) {
	if route, ok := memoryRoomOpenRoutes[pattern]; ok {
		return route, true
	}
	route, ok := memoryRoomClosedRoutes[pattern]
	return route, ok
}

func callMemoryRoomRoute(h *Handler, pattern string) *httptest.ResponseRecorder {
	mux := http.NewServeMux()
	h.Register(mux)
	route, _ := memoryRoomReleaseRouteEntry(pattern)
	method, path := memoryRoomConcreteRoute(pattern, route.query)
	req := httptest.NewRequest(method, path, strings.NewReader(route.body))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	return rec
}

// The discovery half: every registered memory-room route carries a decision,
// and the two tables together account for exactly the routes the package mounts.
func TestMemoryRoomReleaseTablesCoverEveryRegisteredRoute(t *testing.T) {
	routes := registeredMemoryRoomRoutes(t)

	if len(routes) != memoryRoomSurfaceRouteCount {
		t.Fatalf("the package mounts %d memory-room routes, but this file expects %d — "+
			"update memoryRoomSurfaceRouteCount and the tables together with a release "+
			"decision for the new route", len(routes), memoryRoomSurfaceRouteCount)
	}
	if n := len(memoryRoomOpenRoutes) + len(memoryRoomClosedRoutes); n != len(routes) {
		t.Fatalf("the release tables hold %d routes but the package mounts %d", n, len(routes))
	}

	seen := map[string]bool{}
	for _, pattern := range routes {
		if seen[pattern] {
			t.Fatalf("%s registered twice", pattern)
		}
		seen[pattern] = true

		open, isOpen := memoryRoomOpenRoutes[pattern]
		closed, isClosed := memoryRoomClosedRoutes[pattern]
		switch {
		case isOpen && isClosed:
			t.Fatalf("%s is in both release tables", pattern)
		case !isOpen && !isClosed:
			t.Fatalf("%s is registered but appears in neither memoryRoomClosedRoutes nor "+
				"memoryRoomOpenRoutes — decide whether the memory_rooms kill switch takes it "+
				"down before it ships", pattern)
		}
		route := open
		if isClosed {
			route = closed
		}
		if route.reason == "" {
			t.Fatalf("%s has a table entry with no reason", pattern)
		}
		if route.proof == nil {
			t.Fatalf("%s has a table entry with no proof of reachability", pattern)
		}
	}

	for pattern := range memoryRoomOpenRoutes {
		if !seen[pattern] {
			t.Errorf("memoryRoomOpenRoutes names %q, which the package no longer registers", pattern)
		}
	}
	for pattern := range memoryRoomClosedRoutes {
		if !seen[pattern] {
			t.Errorf("memoryRoomClosedRoutes names %q, which the package no longer registers", pattern)
		}
	}
}

// The behavioural half, flag OFF: closed routes answer the release refusal AND
// leave the store untouched; allow-listed routes reach real handler behaviour.
func TestMemoryRoomsReleaseFlagOffClosesTheWholeLearnerSurface(t *testing.T) {
	for _, pattern := range registeredMemoryRoomRoutes(t) {
		t.Run(pattern, func(t *testing.T) {
			h, store := memoryRoomReleaseHandler(false)
			rec := callMemoryRoomRoute(h, pattern)

			if open, ok := memoryRoomOpenRoutes[pattern]; ok {
				if isMemoryRoomReleaseRefusal(rec) {
					t.Fatalf("%s must stay open while memory_rooms is off (%s), got the release refusal",
						pattern, open.reason)
				}
				// Not-503 is not reachability: prove the route did its job.
				open.proof(t, rec, store)
				return
			}

			closed := memoryRoomClosedRoutes[pattern]
			if !isMemoryRoomReleaseRefusal(rec) {
				t.Fatalf("%s is closed (%s) so it must answer the release refusal (503 + "+
					"Retry-After: 60) while memory_rooms is off; got %d retry-after=%q body=%s",
					pattern, closed.reason, rec.Code, rec.Header().Get("Retry-After"), rec.Body.String())
			}
			if n := store.writes(); n != 0 {
				t.Fatalf("%s refused with 503 but %d write(s) had already landed (%s) — "+
					"the gate runs after the write", pattern, n, store.writeSummary())
			}
			// A refusal must never be cached: the two public mirrors set a
			// `public` Cache-Control on success, and a shared cache holding the
			// refusal would outlive the flag flip in both directions.
			if got := rec.Header().Get("Cache-Control"); strings.Contains(got, "public") {
				t.Fatalf("%s answered the release refusal with Cache-Control=%q", pattern, got)
			}
		})
	}
}

// The kill switch must not be a permanent refusal: with the gate on, every
// route — closed ones included — reaches real handler behaviour.
func TestMemoryRoomRoutesReopenWhenFlagIsOn(t *testing.T) {
	for _, pattern := range registeredMemoryRoomRoutes(t) {
		t.Run(pattern, func(t *testing.T) {
			h, store := memoryRoomReleaseHandler(true)
			rec := callMemoryRoomRoute(h, pattern)
			if isMemoryRoomReleaseRefusal(rec) {
				t.Fatalf("%s answered the release refusal with memory_rooms ON", pattern)
			}
			route, _ := memoryRoomReleaseRouteEntry(pattern)
			route.proof(t, rec, store)
		})
	}
}

// Gating the rest of the surface must not have coupled it to the `scenes`
// release flag, and must not have moved the problem_scenes paywall. The room
// read has its own dedicated pair of tests
// (TestMemoryRoomsSurviveASceneBookTakedown); this one covers the four routes
// that were ungated until now.
func TestMemoryRoomSurfaceStaysIndependentOfTheScenesFlag(t *testing.T) {
	for pattern := range memoryRoomClosedRoutes {
		if pattern == "GET /api/learn/memory-rooms/{itemId}" {
			continue
		}
		t.Run(pattern, func(t *testing.T) {
			h, store := memoryRoomReleaseHandler(true)
			h.SetFeatureGate(featureflags.StaticGate{
				featureflags.Scenes: false, featureflags.MemoryRooms: true,
			})
			rec := callMemoryRoomRoute(h, pattern)
			if isMemoryRoomReleaseRefusal(rec) {
				t.Fatalf("%s closed on a Scene Book takedown; memory rooms are an "+
					"independent kill switch", pattern)
			}
			memoryRoomClosedRoutes[pattern].proof(t, rec, store)
		})
	}
}
