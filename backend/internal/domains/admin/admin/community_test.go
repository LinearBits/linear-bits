//go:build integration

package admin

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

var communityReadRoutes = []string{
	"/api/admin/community/overview",
	"/api/admin/community/comments",
	"/api/admin/community/comments/11111111-1111-4111-8111-111111111111",
	"/api/admin/community/reactions",
	"/api/admin/community/content-reactions",
	"/api/admin/community/export.csv",
}

func communityGet(mux *http.ServeMux, path string) int {
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
	return rec.Code
}

// Every read is the module's `view` grant: an operator holding `manage` on
// everything else is refused, and a `view` grant reaches the handler (500 here,
// because the mux is wired to no working database — that is past the gate).
func TestCommunityReadRoutesFollowTheViewGrant(t *testing.T) {
	t.Parallel()
	outsider := accessMux(identitykit.RoleAdmin, "staff@linearbits.com",
		map[string]string{identitykit.ModuleFeedback: identitykit.GrantManage, identitykit.ModuleUsers: identitykit.GrantManage})
	viewer := accessMux(identitykit.RoleAdmin, "staff@linearbits.com",
		map[string]string{identitykit.ModuleCommunity: identitykit.GrantView})
	owner := accessMux(identitykit.RoleOwner, "owner@linearbits.com")
	for _, path := range communityReadRoutes {
		if code := communityGet(outsider, path); code != http.StatusForbidden {
			t.Errorf("GET %s without a community grant = %d, want 403", path, code)
		}
		if code := communityGet(viewer, path); code != http.StatusInternalServerError {
			t.Errorf("GET %s with community:view = %d, want 500 (past the gate, no database)", path, code)
		}
		if code := communityGet(owner, path); code != http.StatusInternalServerError {
			t.Errorf("GET %s as owner = %d, want 500 (past the gate, no database)", path, code)
		}
	}
	// Community rides on the legacy `feedback` resource: support reads and
	// moderates it, editor never held it.
	support := accessMux(identitykit.RoleSupport, "support@linearbits.com")
	if code := communityGet(support, "/api/admin/community/overview"); code != http.StatusInternalServerError {
		t.Errorf("GET overview as support = %d, want 500 (past the gate, no database)", code)
	}
	editor := accessMux(identitykit.RoleEditor, "editor@linearbits.com")
	if code := communityGet(editor, "/api/admin/community/overview"); code != http.StatusForbidden {
		t.Errorf("GET overview as editor = %d, want 403", code)
	}
}

// Restore is refused when the author removed their own comment: the operator
// has nothing to put back on the learner's behalf.
func TestCommunityDeletedBySelf(t *testing.T) {
	t.Parallel()
	author, other := "52000000-0000-4000-8000-000000000001", "52000000-0000-4000-8000-000000000002"
	cases := []struct {
		name string
		c    communityComment
		want bool
	}{
		{"live", communityComment{ProfileID: &author}, false},
		{"removed by an operator", communityComment{ProfileID: &author, DeletedByProfileID: &other}, false},
		{"removed by the author", communityComment{ProfileID: &author, DeletedByProfileID: &author}, true},
		{"anonymous author", communityComment{DeletedByProfileID: &other}, false},
		{"orphaned deletion", communityComment{ProfileID: &author}, false},
	}
	for _, tc := range cases {
		if got := communityDeletedBySelf(tc.c); got != tc.want {
			t.Errorf("%s: deletedBySelf = %v, want %v", tc.name, got, tc.want)
		}
	}
	requiredJSONKeys(t, communityComment{}, "deletedBySelf", "deletedByProfileId")
}

// The two mutations need `manage`; `view` is refused before any body is read.
func TestCommunityWriteRoutesRequireManage(t *testing.T) {
	t.Parallel()
	const id = "11111111-1111-4111-8111-111111111111"
	routes := []struct{ method, path string }{
		{http.MethodDelete, "/api/admin/community/comments/" + id},
		{http.MethodPost, "/api/admin/community/comments/" + id + "/restore"},
	}
	send := func(mux *http.ServeMux, method, path, body string) int {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(method, path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		mux.ServeHTTP(rec, req)
		return rec.Code
	}
	viewer := accessMux(identitykit.RoleAdmin, "staff@linearbits.com",
		map[string]string{identitykit.ModuleCommunity: identitykit.GrantView})
	manager := accessMux(identitykit.RoleAdmin, "staff@linearbits.com",
		map[string]string{identitykit.ModuleCommunity: identitykit.GrantManage})
	feedback := accessMux(identitykit.RoleAdmin, "staff@linearbits.com",
		map[string]string{identitykit.ModuleFeedback: identitykit.GrantManage})
	for _, rt := range routes {
		if code := send(viewer, rt.method, rt.path, `{"reason":"spam"}`); code != http.StatusForbidden {
			t.Errorf("%s %s with community:view = %d, want 403", rt.method, rt.path, code)
		}
		if code := send(feedback, rt.method, rt.path, `{"reason":"spam"}`); code != http.StatusForbidden {
			t.Errorf("%s %s with feedback:manage = %d, want 403", rt.method, rt.path, code)
		}
		if code := send(manager, rt.method, rt.path, `{"reason":"spam"}`); code != http.StatusInternalServerError {
			t.Errorf("%s %s with community:manage = %d, want 500 (past the gate, no database)", rt.method, rt.path, code)
		}
	}
}

func TestCommunityQueryParsing(t *testing.T) {
	t.Parallel()
	for raw, want := range map[string]struct {
		kind string
		ok   bool
	}{
		"":             {"", true},
		"item":         {"item", true},
		" Memory_Room": {"memory_room", true},
		"article":      {"article", true},
		"animation":    {"", false},
		"profiles":     {"", false},
	} {
		kind, ok := parseCommunityEntityType(raw, communityOrbitEntityTypes)
		if kind != want.kind || ok != want.ok {
			t.Errorf("orbit entity %q = (%q, %v), want (%q, %v)", raw, kind, ok, want.kind, want.ok)
		}
	}
	if kind, ok := parseCommunityEntityType("animation", communityContentEntityTypes); !ok || kind != "animation" {
		t.Errorf("content entity animation = (%q, %v), want accepted", kind, ok)
	}
	// Room votes moved to orbit_reactions (migration 320).
	if _, ok := parseCommunityEntityType("memory_room", communityContentEntityTypes); ok {
		t.Error("content entity memory_room accepted, want 400: room votes live on the orbit")
	}

	r := httptest.NewRequest(http.MethodGet, "/x?page=3&pageSize=500", nil)
	if page, size := parseCommunityPage(r); page != 3 || size != communityPageMax {
		t.Errorf("page/size = %d/%d, want 3/%d", page, size, communityPageMax)
	}
	r = httptest.NewRequest(http.MethodGet, "/x?page=-1&pageSize=0", nil)
	if page, size := parseCommunityPage(r); page != 1 || size != communityPageDefault {
		t.Errorf("page/size = %d/%d, want 1/%d", page, size, communityPageDefault)
	}

	r = httptest.NewRequest(http.MethodGet, "/x", nil)
	if f, msg := parseCommunityCommentFilter(r); msg != "" || f.status != "live" {
		t.Errorf("default filter = %+v %q, want status live", f, msg)
	}
	r = httptest.NewRequest(http.MethodGet, "/x?status=spam", nil)
	if _, msg := parseCommunityCommentFilter(r); msg == "" {
		t.Error("status=spam should be rejected")
	}
	r = httptest.NewRequest(http.MethodGet, "/x?profileId=not-a-uuid", nil)
	if _, msg := parseCommunityCommentFilter(r); msg == "" {
		t.Error("profileId=not-a-uuid should be rejected")
	}
	r = httptest.NewRequest(http.MethodGet, "/x?status=ALL&entityType=scene&q=two%25", nil)
	f, msg := parseCommunityCommentFilter(r)
	if msg != "" || f.status != "all" || f.entityType != "scene" || f.q != "two%" {
		t.Errorf("filter = %+v %q", f, msg)
	}
	var gotFilter H2OrbitCommentFilter
	h := &Handler{h2: H2Ports{Orbit: spyOrbitFilterPort{onList: func(filter H2OrbitCommentFilter) { gotFilter = filter }}}}
	if _, _, err := h.queryCommunityComments(context.Background(), f, 10, 0, false); err != nil {
		t.Fatalf("queryCommunityComments: %v", err)
	}
	if gotFilter.Status != "all" || gotFilter.EntityType != "scene" || gotFilter.Like != `%two\%%` {
		t.Errorf("forwarded filter = %+v, want status=all entityType=scene like=%%two\\%%%%", gotFilter)
	}
}

type spyOrbitFilterPort struct {
	H2OrbitPort
	onList func(H2OrbitCommentFilter)
}

func (s spyOrbitFilterPort) ListComments(_ context.Context, f H2OrbitCommentFilter, _, _ int, _ bool) ([]H2OrbitCommentRow, int, error) {
	if s.onList != nil {
		s.onList(f)
	}
	return nil, 0, nil
}

func TestCommunityCSVSafe(t *testing.T) {
	t.Parallel()
	got := communityCSVSafe([]string{"=1+1", "+x", "-y", "@z", "plain", ""})
	want := []string{"'=1+1", "'+x", "'-y", "'@z", "plain", ""}
	for i := range want {
		if got[i] != want[i] {
			t.Errorf("cell %d = %q, want %q", i, got[i], want[i])
		}
	}
}

type communityTestAuth struct{ p *identitykit.Profile }

func (a communityTestAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return a.p, 0, ""
}

func (communityTestAuth) StartImpersonation(context.Context, string) error { return nil }

// Delete and restore are one soft-delete toggle that commits with its audit
// row; a second delete or restore is a 409, never a silent no-op.
func TestCommunityCommentDeleteRestoreRoundTrip(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	const operatorID = "52000000-0000-4000-8000-000000000301"
	const authorID = "52000000-0000-4000-8000-000000000302"
	const commentID = "52000000-0000-4000-8000-000000000303"
	const selfRemovedID = "52000000-0000-4000-8000-000000000304"
	const erasedID = "52000000-0000-4000-8000-000000000305"
	clean := func() {
		_, _ = pool.Exec(ctx, `delete from learn.orbit_comments where id in ($1, $2, $3)`, commentID, selfRemovedID, erasedID)
		_, _ = pool.Exec(ctx, `delete from platform.audit_logs where actor_profile_id = $1 or record_id in ($2, $3, $4)`, operatorID, commentID, selfRemovedID, erasedID)
		_, _ = pool.Exec(ctx, `delete from identity.user_roles where user_id in ($1, $2)`, operatorID, authorID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id in ($1, $2)`, operatorID, authorID)
	}
	clean()
	defer clean()
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous)
values
  ($1, 'community-op-301@example.com', 'Community Op', false),
  ($2, 'community-author-302@example.com', 'Author', false)`,
		operatorID, authorID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into identity.user_roles (user_id, role) values ($1, 'admin')`, operatorID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into learn.orbit_comments (id, entity_type, entity_id, profile_id, reaction, body)
values ($1, 'item', 'two-sum', $2, 'locks-in', 'admintest community comment')`, commentID, authorID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into learn.orbit_comments (id, entity_type, entity_id, profile_id, reaction, body, deleted_at, deleted_by_profile_id)
values ($1, 'item', 'two-sum', $2, 'locks-in', 'admintest self removed', now(), $2)`, selfRemovedID, authorID); err != nil {
		t.Fatal(err)
	}
	// What account erasure leaves of a comment: no author, taken down, no words.
	if _, err := pool.Exec(ctx, `
insert into learn.orbit_comments (id, entity_type, entity_id, profile_id, reaction, body, deleted_at)
values ($1, 'item', 'two-sum', null, 'locks-in', '[erased]', now())`, erasedID); err != nil {
		t.Fatal(err)
	}

	mux := http.NewServeMux()
	NewHandler(database.NewDB(pool), nil, nil, nil, communityTestAuth{p: &identitykit.Profile{
		ID: operatorID, Email: "community-op-301@example.com", AdminRole: identitykit.RoleAdmin,
		AdminModules: map[string]string{identitykit.ModuleCommunity: identitykit.GrantManage},
	}}, TestOwnership(database.NewDB(pool))).Register(mux)
	send := func(method, path, body string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(method, path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		mux.ServeHTTP(rec, req)
		return rec
	}
	path := "/api/admin/community/comments/" + commentID

	if rec := send(http.MethodDelete, path, `{"reason":""}`); rec.Code != http.StatusBadRequest {
		t.Fatalf("empty reason status = %d, body = %s", rec.Code, rec.Body.String())
	}
	rec := send(http.MethodDelete, path, `{"reason":"spam"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("delete status = %d, body = %s", rec.Code, rec.Body.String())
	}
	var out struct {
		OK   bool             `json:"ok"`
		Item communityComment `json:"item"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatal(err)
	}
	if !out.OK || out.Item.DeletedAt == nil || out.Item.DeletedByProfileID == nil || *out.Item.DeletedByProfileID != operatorID {
		t.Fatalf("delete response = %s", rec.Body.String())
	}
	if out.Item.DeletedBySelf {
		t.Fatalf("an operator removal must not read as the author's own: %s", rec.Body.String())
	}
	if out.Item.AuthorEmail != "community-author-302@example.com" || out.Item.AuthorName != "Author" {
		t.Fatalf("author join = %q / %q", out.Item.AuthorEmail, out.Item.AuthorName)
	}
	if rec := send(http.MethodDelete, path, `{"reason":"spam"}`); rec.Code != http.StatusConflict {
		t.Fatalf("second delete status = %d, want 409", rec.Code)
	}

	if rec := send(http.MethodGet, "/api/admin/community/comments?status=live&q=admintest", ""); rec.Code != http.StatusOK ||
		!strings.Contains(rec.Body.String(), `"total":0`) {
		t.Fatalf("deleted comment leaked into the live list: %d %s", rec.Code, rec.Body.String())
	}
	if rec := send(http.MethodGet, "/api/admin/community/comments?status=deleted&q=admintest", ""); rec.Code != http.StatusOK ||
		!strings.Contains(rec.Body.String(), commentID) {
		t.Fatalf("deleted list: %d %s", rec.Code, rec.Body.String())
	}
	if rec := send(http.MethodGet, path, ""); rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"thread":[]`) {
		t.Fatalf("detail of a deleted comment should carry an empty live thread: %d %s", rec.Code, rec.Body.String())
	}

	rec = send(http.MethodPost, path+"/restore", `{"reason":"appeal"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("restore status = %d, body = %s", rec.Code, rec.Body.String())
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatal(err)
	}
	if out.Item.DeletedAt != nil || out.Item.DeletedByProfileID != nil {
		t.Fatalf("restore response = %s", rec.Body.String())
	}
	if rec := send(http.MethodPost, path+"/restore", `{"reason":"appeal"}`); rec.Code != http.StatusConflict {
		t.Fatalf("second restore status = %d, want 409", rec.Code)
	}

	// A comment the author removed themselves is reported as such and never
	// restored on their behalf.
	selfPath := "/api/admin/community/comments/" + selfRemovedID
	if rec := send(http.MethodGet, selfPath, ""); rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"deletedBySelf":true`) {
		t.Fatalf("self-removed detail: %d %s", rec.Code, rec.Body.String())
	}
	if rec := send(http.MethodGet, "/api/admin/community/comments?status=deleted&q=self+removed", ""); rec.Code != http.StatusOK ||
		!strings.Contains(rec.Body.String(), `"deletedBySelf":true`) {
		t.Fatalf("self-removed list: %d %s", rec.Code, rec.Body.String())
	}
	if rec := send(http.MethodPost, selfPath+"/restore", `{"reason":"appeal"}`); rec.Code != http.StatusConflict ||
		!strings.Contains(rec.Body.String(), "author removed this comment") {
		t.Fatalf("restore of a self-removed comment = %d %s, want 409", rec.Code, rec.Body.String())
	}
	var stillDeleted bool
	if err := pool.QueryRow(ctx, `select deleted_at is not null from learn.orbit_comments where id = $1`, selfRemovedID).Scan(&stillDeleted); err != nil || !stillDeleted {
		t.Fatalf("self-removed comment should stay deleted: %v err = %v", stillDeleted, err)
	}
	// An erased author's comment is never put back in the thread.
	if rec := send(http.MethodPost, "/api/admin/community/comments/"+erasedID+"/restore", `{"reason":"appeal"}`); rec.Code != http.StatusConflict ||
		!strings.Contains(rec.Body.String(), "erased") {
		t.Fatalf("restore of an erased author's comment = %d %s, want 409", rec.Code, rec.Body.String())
	}
	if rec := send(http.MethodGet, path, ""); rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"thread":[{`) {
		t.Fatalf("restored comment should be back in its thread: %d %s", rec.Code, rec.Body.String())
	}

	var actions []string
	rows, err := pool.Query(ctx, `select action from platform.audit_logs where record_id = $1 order by seq_id`, commentID)
	if err != nil {
		t.Fatal(err)
	}
	for rows.Next() {
		var a string
		if err := rows.Scan(&a); err != nil {
			t.Fatal(err)
		}
		actions = append(actions, a)
	}
	rows.Close()
	if strings.Join(actions, ",") != auditCommunityCommentDelete+","+auditCommunityCommentRestore {
		t.Fatalf("audit actions = %v", actions)
	}

	// The author's own later removal stands, though a moderator once removed
	// and restored this comment.
	if _, err := pool.Exec(ctx, `
update learn.orbit_comments set deleted_at = now(), deleted_by_profile_id = profile_id where id = $1`, commentID); err != nil {
		t.Fatal(err)
	}
	if rec := send(http.MethodPost, path+"/restore", `{"reason":"appeal"}`); rec.Code != http.StatusConflict ||
		!strings.Contains(rec.Body.String(), "author removed this comment") {
		t.Fatalf("restore over the author's own removal = %d %s, want 409", rec.Code, rec.Body.String())
	}

	if rec := send(http.MethodGet, "/api/admin/community/export.csv?status=all&q=admintest", ""); rec.Code != http.StatusOK ||
		!strings.HasPrefix(rec.Body.String(), "id,entity_type,entity_id,") || !strings.Contains(rec.Body.String(), commentID) {
		t.Fatalf("export: %d %s", rec.Code, rec.Body.String())
	}
	var exports int
	if err := pool.QueryRow(ctx, `select count(*) from platform.audit_logs
where actor_profile_id = $1 and action = 'export' and resource = 'community_comments'`, operatorID).Scan(&exports); err != nil || exports != 1 {
		t.Fatalf("export audit rows = %d err = %v", exports, err)
	}
	if rec := send(http.MethodGet, "/api/admin/community/overview", ""); rec.Code != http.StatusOK ||
		!strings.Contains(rec.Body.String(), `"available":true`) {
		t.Fatalf("overview: %d %s", rec.Code, rec.Body.String())
	}
	if rec := send(http.MethodGet, "/api/admin/community/reactions?sort=recent", ""); rec.Code != http.StatusOK {
		t.Fatalf("reactions: %d %s", rec.Code, rec.Body.String())
	}
	if rec := send(http.MethodGet, "/api/admin/community/content-reactions?entityType=item", ""); rec.Code != http.StatusBadRequest {
		t.Fatalf("content-reactions entityType=item should be 400, got %d", rec.Code)
	}
}
