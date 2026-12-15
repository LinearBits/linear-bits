package orbit

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"sort"
	"strings"
	"testing"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// --- test doubles ---

const (
	adaID  = "11111111-1111-1111-1111-111111111111"
	bobID  = "22222222-2222-2222-2222-222222222222"
	modID  = "33333333-3333-3333-3333-333333333333"
	itemID = "two-sum-sorted"
)

type memStore struct {
	reactions map[string]map[string]string // entity key → profile → reaction
	comments  []Comment
	profiles  map[string]Author
	seq       int
	clock     time.Time
	// hidden are entity keys the catalog does not show (made up or a draft).
	hidden map[string]bool
}

func newMemStore() *memStore {
	return &memStore{
		reactions: map[string]map[string]string{},
		profiles: map[string]Author{
			adaID: {ProfileID: adaID, DisplayName: "Ada", AvatarSeed: "buffer"},
			bobID: {ProfileID: bobID, DisplayName: "Bob", AvatarSeed: "cache"},
			modID: {ProfileID: modID, DisplayName: "Mod", AvatarSeed: "kernel"},
		},
		clock: time.Date(2026, 9, 14, 12, 0, 0, 0, time.UTC),
	}
}

func key(entityType, entityID string) string { return entityType + "\x00" + entityID }

func (s *memStore) tick() time.Time {
	s.clock = s.clock.Add(time.Second)
	return s.clock
}

func (s *memStore) UpsertReaction(_ context.Context, entityType, entityID, profileID, reaction string) error {
	k := key(entityType, entityID)
	if s.reactions[k] == nil {
		s.reactions[k] = map[string]string{}
	}
	s.reactions[k][profileID] = reaction
	return nil
}

func (s *memStore) DeleteReaction(_ context.Context, entityType, entityID, profileID string) error {
	delete(s.reactions[key(entityType, entityID)], profileID)
	return nil
}

func (s *memStore) Levels(_ context.Context, entityType, entityID string) (map[string]int, error) {
	out := map[string]int{}
	for _, reaction := range s.reactions[key(entityType, entityID)] {
		out[reaction]++
	}
	return out, nil
}

func (s *memStore) MyReaction(_ context.Context, entityType, entityID, profileID string) (string, error) {
	return s.reactions[key(entityType, entityID)][profileID], nil
}

func (s *memStore) Electrons(_ context.Context, entityType, entityID string, perShell int) ([]Electron, map[string]int, error) {
	var out []Electron
	seen := map[string]int{}
	overflow := map[string]int{}
	ids := make([]string, 0)
	for id := range s.reactions[key(entityType, entityID)] {
		ids = append(ids, id)
	}
	sort.Strings(ids)
	for _, id := range ids {
		reaction := s.reactions[key(entityType, entityID)][id]
		if seen[reaction] >= perShell {
			overflow[reaction]++
			continue
		}
		seen[reaction]++
		author := s.profiles[id]
		out = append(out, Electron{ProfileID: id, DisplayName: author.DisplayName, AvatarSeed: author.AvatarSeed, Reaction: reaction, ReactedAt: s.clock})
	}
	return out, overflow, nil
}

func (s *memStore) live(entityType, entityID string) []Comment {
	var out []Comment
	for i := len(s.comments) - 1; i >= 0; i-- {
		c := s.comments[i]
		if c.EntityType == entityType && c.EntityID == entityID && c.Body != "" {
			out = append(out, c)
		}
	}
	return out
}

func (s *memStore) ListComments(_ context.Context, entityType, entityID string, before time.Time, beforeID string, limit int) ([]Comment, error) {
	out := make([]Comment, 0)
	for _, c := range s.live(entityType, entityID) {
		if !before.IsZero() && !c.CreatedAt.Before(before) && !(c.CreatedAt.Equal(before) && c.ID < beforeID) {
			continue
		}
		out = append(out, c)
		if len(out) == limit {
			break
		}
	}
	return out, nil
}

func (s *memStore) ListCommentsByAuthor(_ context.Context, profileID string, before time.Time, beforeID string, limit int) ([]Comment, error) {
	out := make([]Comment, 0)
	for i := len(s.comments) - 1; i >= 0 && len(out) < limit; i-- {
		c := s.comments[i]
		if c.authorID != profileID || c.Body == "" {
			continue
		}
		if !before.IsZero() && !c.CreatedAt.Before(before) && !(c.CreatedAt.Equal(before) && c.ID < beforeID) {
			continue
		}
		out = append(out, c)
	}
	return out, nil
}

func (s *memStore) CountComments(_ context.Context, entityType, entityID string) (int, error) {
	return len(s.live(entityType, entityID)), nil
}

func (s *memStore) InsertComment(_ context.Context, entityType, entityID, profileID, reaction, body string) (Comment, error) {
	s.seq++
	author := s.profiles[profileID]
	c := Comment{
		ID:         fmt.Sprintf("c%03d", s.seq),
		EntityType: entityType,
		EntityID:   entityID,
		Author:     &author,
		Reaction:   reaction,
		Body:       body,
		CreatedAt:  s.tick(),
		authorID:   profileID,
	}
	s.comments = append(s.comments, c)
	return c, nil
}

func (s *memStore) InsertCommentWithinBudget(ctx context.Context, entityType, entityID, profileID, reaction, body string, vote bool, since time.Time, budget int) (Comment, error) {
	if n, _ := s.RecentCommentCount(ctx, profileID, since); n >= budget {
		return Comment{}, ErrCommentBudget
	}
	if vote {
		_ = s.UpsertReaction(ctx, entityType, entityID, profileID, reaction)
	}
	return s.InsertComment(ctx, entityType, entityID, profileID, reaction, body)
}

func (s *memStore) GetComment(_ context.Context, id string) (Comment, error) {
	for _, c := range s.comments {
		if c.ID == id && c.Body != "" {
			return c, nil
		}
	}
	return Comment{}, ErrNotFound
}

func (s *memStore) UpdateComment(_ context.Context, id, profileID, body string) (Comment, error) {
	for i, c := range s.comments {
		if c.ID == id && c.Body != "" && c.authorID == profileID {
			at := s.tick()
			s.comments[i].Body = body
			s.comments[i].EditedAt = &at
			return s.comments[i], nil
		}
	}
	return Comment{}, ErrNotFound
}

func (s *memStore) SoftDeleteComment(_ context.Context, id, actorProfileID string, ownerOnly bool) (bool, error) {
	for i, c := range s.comments {
		if c.ID != id || c.Body == "" {
			continue
		}
		if ownerOnly && c.authorID != actorProfileID {
			return false, nil
		}
		s.comments[i].Body = "" // deleted marker
		return true, nil
	}
	return false, nil
}

func (s *memStore) RecentCommentCount(_ context.Context, profileID string, since time.Time) (int, error) {
	n := 0
	for _, c := range s.comments {
		if c.authorID == profileID && c.CreatedAt.After(since) {
			n++
		}
	}
	return n, nil
}

func (s *memStore) EntityVisible(_ context.Context, entityType, entityID string) (bool, error) {
	return !s.hidden[key(entityType, entityID)], nil
}

type stubAuth struct{ p *identitykit.Profile }

func (s stubAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	if s.p == nil {
		return nil, http.StatusUnauthorized, "missing session"
	}
	return s.p, 0, ""
}

func ada() *identitykit.Profile { return &identitykit.Profile{ID: adaID, DisplayName: "Ada"} }
func bob() *identitykit.Profile { return &identitykit.Profile{ID: bobID, DisplayName: "Bob"} }
func moderator() *identitykit.Profile {
	return &identitykit.Profile{ID: modID, DisplayName: "Mod", AdminRole: identitykit.RoleOwner}
}
func guest() *identitykit.Profile {
	return &identitykit.Profile{ID: "44444444-4444-4444-4444-444444444444", IsAnonymous: true}
}

func handler(store Store, p *identitykit.Profile) *Handler {
	h := NewHandler(store, stubAuth{p: p})
	h.SetFeatureGate(featureflags.StaticGate{featureflags.Orbit: true})
	return h
}

func serve(t *testing.T, h *Handler, method, path string, body any) *httptest.ResponseRecorder {
	t.Helper()
	var reader *bytes.Reader
	if body != nil {
		raw, err := json.Marshal(body)
		if err != nil {
			t.Fatalf("marshal: %v", err)
		}
		reader = bytes.NewReader(raw)
	} else {
		reader = bytes.NewReader(nil)
	}
	req := httptest.NewRequest(method, path, reader)
	mux := http.NewServeMux()
	h.Register(mux)
	rr := httptest.NewRecorder()
	mux.ServeHTTP(rr, req)
	return rr
}

func decodeBody(t *testing.T, rr *httptest.ResponseRecorder, dst any) {
	t.Helper()
	if err := json.Unmarshal(rr.Body.Bytes(), dst); err != nil {
		t.Fatalf("decode %q: %v", rr.Body.String(), err)
	}
}

func levelCount(levels []LevelCount, reaction string) int {
	for _, level := range levels {
		if level.Reaction == reaction {
			return level.Count
		}
	}
	return -1
}

var orbitPath = "/api/orbit/item/" + itemID

// --- reads ---

func TestSnapshotIsPublicAndAlwaysListsEveryShell(t *testing.T) {
	store := newMemStore()
	_ = store.UpsertReaction(context.Background(), EntityItem, itemID, bobID, ReactionHardToPicture)
	rr := serve(t, handler(store, nil), http.MethodGet, orbitPath, nil)
	if rr.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rr.Code, rr.Body.String())
	}
	if got := rr.Header().Get("Cache-Control"); got != "private, no-store" {
		t.Fatalf("Cache-Control=%q: a per-viewer body must never be cached", got)
	}
	var snap Snapshot
	decodeBody(t, rr, &snap)
	want := []string{ReactionLocksIn, ReactionOverTheTop, ReactionHardToPicture}
	if len(snap.Levels) != len(want) {
		t.Fatalf("levels=%+v want all three shells", snap.Levels)
	}
	for i, reaction := range want {
		if snap.Levels[i].Reaction != reaction {
			t.Fatalf("shell %d = %q want %q (innermost first)", i, snap.Levels[i].Reaction, reaction)
		}
	}
	if levelCount(snap.Levels, ReactionHardToPicture) != 1 || levelCount(snap.Levels, ReactionLocksIn) != 0 {
		t.Fatalf("levels=%+v", snap.Levels)
	}
	if snap.Mine != nil || snap.CanModerate {
		t.Fatalf("anonymous viewer got mine=%v canModerate=%v", snap.Mine, snap.CanModerate)
	}
	if len(snap.Electrons) != 1 || snap.Electrons[0].DisplayName != "Bob" || snap.Electrons[0].AvatarSeed != "cache" {
		t.Fatalf("electrons=%+v", snap.Electrons)
	}
	if snap.Comments == nil || snap.Overflow == nil {
		t.Fatalf("empty collections must serialize as [] and {}, got %s", rr.Body.String())
	}
}

func TestThreadReadsMaskOtherLearnersAccountIDs(t *testing.T) {
	store := newMemStore()
	ctx := context.Background()
	_ = store.UpsertReaction(ctx, EntityItem, itemID, bobID, ReactionHardToPicture)
	_ = store.UpsertReaction(ctx, EntityItem, itemID, adaID, ReactionLocksIn)
	_, _ = store.InsertComment(ctx, EntityItem, itemID, bobID, ReactionHardToPicture, "his")
	_ = store.UpsertReaction(ctx, EntityItem, "three-sum", bobID, ReactionHardToPicture)

	faces := func(viewer *identitykit.Profile, path string) map[string]string {
		t.Helper()
		var snap Snapshot
		decodeBody(t, serve(t, handler(store, viewer), http.MethodGet, path, nil), &snap)
		out := map[string]string{}
		for _, e := range snap.Electrons {
			out[e.DisplayName] = e.ProfileID
		}
		for _, c := range snap.Comments {
			if c.Author.ProfileID != out[c.Author.DisplayName] {
				t.Fatalf("comment author %q != electron %q on one entity", c.Author.ProfileID, out[c.Author.DisplayName])
			}
		}
		return out
	}
	guest := faces(nil, orbitPath)
	if guest["Bob"] == bobID || guest["Ada"] == adaID || guest["Bob"] == "" {
		t.Fatalf("guest saw account ids: %+v", guest)
	}
	if other := faces(nil, "/api/orbit/item/three-sum"); other["Bob"] == guest["Bob"] {
		t.Fatal("one learner's face id must not repeat across entities")
	}
	if own := faces(ada(), orbitPath); own["Ada"] != adaID || own["Bob"] == bobID {
		t.Fatalf("viewer sees %+v; want own id real and others masked", own)
	}
	if mod := faces(moderator(), orbitPath); mod["Bob"] != bobID {
		t.Fatalf("moderator sees %+v; want real ids", mod)
	}

	var page struct {
		Comments []Comment `json:"comments"`
	}
	decodeBody(t, serve(t, handler(store, nil), http.MethodGet, orbitPath+"/comments", nil), &page)
	if len(page.Comments) != 1 || page.Comments[0].Author.ProfileID != guest["Bob"] {
		t.Fatalf("paged comments = %+v", page.Comments)
	}
}

func TestUnknownEntityTypeIsABadRequest(t *testing.T) {
	rr := serve(t, handler(newMemStore(), nil), http.MethodGet, "/api/orbit/planet/"+itemID, nil)
	if rr.Code != http.StatusBadRequest {
		t.Fatalf("status=%d body=%s", rr.Code, rr.Body.String())
	}
}

func TestSnapshotWithoutAStoreIsUnavailable(t *testing.T) {
	rr := serve(t, handler(nil, nil), http.MethodGet, orbitPath, nil)
	if rr.Code != http.StatusServiceUnavailable {
		t.Fatalf("status=%d body=%s", rr.Code, rr.Body.String())
	}
}

// --- reactions ---

func TestReactionWritesNeedARealAccount(t *testing.T) {
	for name, p := range map[string]*identitykit.Profile{"no session": nil, "guest profile": guest()} {
		t.Run(name, func(t *testing.T) {
			rr := serve(t, handler(newMemStore(), p), http.MethodPut, orbitPath+"/reaction", map[string]string{"reaction": "hard-to-picture"})
			if rr.Code != http.StatusUnauthorized {
				t.Fatalf("status=%d body=%s", rr.Code, rr.Body.String())
			}
		})
	}
}

func TestReactingAgainMovesOneElectron(t *testing.T) {
	store := newMemStore()
	h := handler(store, ada())

	rr := serve(t, h, http.MethodPut, orbitPath+"/reaction", map[string]string{"reaction": "Hard-To-Picture"})
	if rr.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rr.Code, rr.Body.String())
	}
	var out struct {
		Levels []LevelCount `json:"levels"`
		Mine   *string      `json:"mine"`
	}
	decodeBody(t, rr, &out)
	if out.Mine == nil || *out.Mine != ReactionHardToPicture || levelCount(out.Levels, ReactionHardToPicture) != 1 {
		t.Fatalf("after first reaction: %s", rr.Body.String())
	}

	rr = serve(t, h, http.MethodPut, orbitPath+"/reaction", map[string]string{"reaction": "locks-in"})
	decodeBody(t, rr, &out)
	if levelCount(out.Levels, ReactionHardToPicture) != 0 || levelCount(out.Levels, ReactionLocksIn) != 1 || *out.Mine != ReactionLocksIn {
		t.Fatalf("a second reaction must move, not add: %s", rr.Body.String())
	}

	rr = serve(t, h, http.MethodDelete, orbitPath+"/reaction", nil)
	if rr.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rr.Code, rr.Body.String())
	}
	decodeBody(t, rr, &out)
	if out.Mine != nil || levelCount(out.Levels, ReactionLocksIn) != 0 {
		t.Fatalf("after clearing: %s", rr.Body.String())
	}
}

func TestUnknownReactionIsRejected(t *testing.T) {
	rr := serve(t, handler(newMemStore(), ada()), http.MethodPut, orbitPath+"/reaction", map[string]string{"reaction": "meh"})
	if rr.Code != http.StatusBadRequest {
		t.Fatalf("status=%d body=%s", rr.Code, rr.Body.String())
	}
}

// --- comments ---

func TestPostCommentClipsTheBodyAndStampsTheReaction(t *testing.T) {
	store := newMemStore()
	h := handler(store, ada())
	long := strings.Repeat("é", MaxCommentChars+40)
	rr := serve(t, h, http.MethodPost, orbitPath+"/comments", map[string]string{"body": long, "reaction": "hard-to-picture"})
	if rr.Code != http.StatusCreated {
		t.Fatalf("status=%d body=%s", rr.Code, rr.Body.String())
	}
	var out struct {
		Comment Comment      `json:"comment"`
		Levels  []LevelCount `json:"levels"`
		Mine    *string      `json:"mine"`
	}
	decodeBody(t, rr, &out)
	if n := utf8.RuneCountInString(out.Comment.Body); n != MaxCommentChars {
		t.Fatalf("body runes=%d want %d (clip by rune, not byte)", n, MaxCommentChars)
	}
	if out.Comment.Reaction != ReactionHardToPicture || !out.Comment.Mine || out.Comment.Author == nil || out.Comment.Author.DisplayName != "Ada" {
		t.Fatalf("comment=%+v", out.Comment)
	}
	if levelCount(out.Levels, ReactionHardToPicture) != 1 || out.Mine == nil || *out.Mine != ReactionHardToPicture {
		t.Fatalf("posting with a grade must also react: %s", rr.Body.String())
	}

	// A follow-up without a grade still carries the author's current shell.
	rr = serve(t, h, http.MethodPost, orbitPath+"/comments", map[string]string{"body": "still hard"})
	decodeBody(t, rr, &out)
	if out.Comment.Reaction != ReactionHardToPicture {
		t.Fatalf("second comment reaction=%q want the standing one", out.Comment.Reaction)
	}
}

func TestEmptyCommentIsRejected(t *testing.T) {
	rr := serve(t, handler(newMemStore(), ada()), http.MethodPost, orbitPath+"/comments", map[string]string{"body": "  \x00 "})
	if rr.Code != http.StatusBadRequest {
		t.Fatalf("status=%d body=%s", rr.Code, rr.Body.String())
	}
}

func TestCommentWritesNeedARealAccount(t *testing.T) {
	rr := serve(t, handler(newMemStore(), guest()), http.MethodPost, orbitPath+"/comments", map[string]string{"body": "hi"})
	if rr.Code != http.StatusUnauthorized {
		t.Fatalf("status=%d body=%s", rr.Code, rr.Body.String())
	}
}

func TestCommentBudgetAnswers429WithRetryAfter(t *testing.T) {
	store := newMemStore()
	for i := 0; i < commentBudget; i++ {
		if _, err := store.InsertComment(context.Background(), EntityItem, itemID, adaID, "", "spam"); err != nil {
			t.Fatal(err)
		}
	}
	h := handler(store, ada())
	h.now = func() time.Time { return store.clock }
	rr := serve(t, h, http.MethodPost, orbitPath+"/comments", map[string]string{"body": "one more"})
	if rr.Code != http.StatusTooManyRequests || rr.Header().Get("Retry-After") == "" {
		t.Fatalf("status=%d retry-after=%q body=%s", rr.Code, rr.Header().Get("Retry-After"), rr.Body.String())
	}
}

// staleCountStore answers the handler's early count before a concurrent post
// has landed; the insert then sees the budget spent.
type staleCountStore struct{ *memStore }

func (staleCountStore) RecentCommentCount(context.Context, string, time.Time) (int, error) {
	return 0, nil
}

func TestCommentBudgetHoldsWhenTheEarlyCountIsStale(t *testing.T) {
	store := newMemStore()
	for i := 0; i < commentBudget; i++ {
		if _, err := store.InsertComment(context.Background(), EntityItem, itemID, adaID, "", "spam"); err != nil {
			t.Fatal(err)
		}
	}
	h := handler(staleCountStore{store}, ada())
	h.now = func() time.Time { return store.clock }
	rr := serve(t, h, http.MethodPost, orbitPath+"/comments", map[string]string{"body": "one more"})
	if rr.Code != http.StatusTooManyRequests || rr.Header().Get("Retry-After") == "" {
		t.Fatalf("status=%d retry-after=%q body=%s", rr.Code, rr.Header().Get("Retry-After"), rr.Body.String())
	}
	if n, _ := store.RecentCommentCount(context.Background(), adaID, time.Time{}); n != commentBudget {
		t.Fatalf("%d comments stored, want the budget of %d", n, commentBudget)
	}
}

func TestRefusedCommentLeavesTheVoteWhereItWas(t *testing.T) {
	store := newMemStore()
	ctx := context.Background()
	_ = store.UpsertReaction(ctx, EntityItem, itemID, adaID, ReactionHardToPicture)
	for i := 0; i < commentBudget; i++ {
		if _, err := store.InsertComment(ctx, EntityItem, itemID, adaID, "", "spam"); err != nil {
			t.Fatal(err)
		}
	}
	h := handler(staleCountStore{store}, ada())
	h.now = func() time.Time { return store.clock }
	rr := serve(t, h, http.MethodPost, orbitPath+"/comments", map[string]string{"body": "one more", "reaction": ReactionLocksIn})
	if rr.Code != http.StatusTooManyRequests {
		t.Fatalf("status=%d body=%s", rr.Code, rr.Body.String())
	}
	if got, _ := store.MyReaction(ctx, EntityItem, itemID, adaID); got != ReactionHardToPicture {
		t.Fatalf("vote = %q after a refused post, want %q", got, ReactionHardToPicture)
	}
}

func TestMyCommentsListsOnlyTheViewersLiveComments(t *testing.T) {
	store := newMemStore()
	ctx := context.Background()
	first, _ := store.InsertComment(ctx, EntityItem, itemID, adaID, ReactionOverTheTop, "first")
	_, _ = store.InsertComment(ctx, EntityItem, itemID, bobID, "", "his")
	second, _ := store.InsertComment(ctx, EntityItem, "three-sum", adaID, "", "second")
	gone, _ := store.InsertComment(ctx, EntityItem, itemID, adaID, "", "gone")
	if _, err := store.SoftDeleteComment(ctx, gone.ID, adaID, true); err != nil {
		t.Fatal(err)
	}

	rr := serve(t, handler(store, ada()), http.MethodGet, "/api/orbit/comments/mine", nil)
	if rr.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rr.Code, rr.Body.String())
	}
	var body struct {
		Comments []Comment `json:"comments"`
	}
	decodeBody(t, rr, &body)
	if len(body.Comments) != 2 || body.Comments[0].ID != second.ID || body.Comments[1].ID != first.ID {
		t.Fatalf("comments = %+v", body.Comments)
	}
	for _, c := range body.Comments {
		if !c.Mine {
			t.Fatalf("comment %s not stamped mine", c.ID)
		}
	}

	rr = serve(t, handler(store, nil), http.MethodGet, "/api/orbit/comments/mine", nil)
	if rr.Code != http.StatusUnauthorized {
		t.Fatalf("guest status=%d body=%s", rr.Code, rr.Body.String())
	}
}

func TestEditAndDeleteRespectOwnership(t *testing.T) {
	store := newMemStore()
	adas, _ := store.InsertComment(context.Background(), EntityItem, itemID, adaID, ReactionOverTheTop, "mine")
	bobs, _ := store.InsertComment(context.Background(), EntityItem, itemID, bobID, "", "his")

	rr := serve(t, handler(store, ada()), http.MethodPatch, "/api/orbit/comments/"+adas.ID, map[string]string{"body": "mine, edited"})
	if rr.Code != http.StatusOK {
		t.Fatalf("own edit status=%d body=%s", rr.Code, rr.Body.String())
	}
	var edited struct {
		Comment Comment `json:"comment"`
	}
	decodeBody(t, rr, &edited)
	if edited.Comment.Body != "mine, edited" || edited.Comment.EditedAt == nil || !edited.Comment.Mine {
		t.Fatalf("edited=%+v", edited.Comment)
	}

	rr = serve(t, handler(store, ada()), http.MethodPatch, "/api/orbit/comments/"+bobs.ID, map[string]string{"body": "not mine"})
	if rr.Code != http.StatusNotFound {
		t.Fatalf("editing someone else's comment: status=%d want 404", rr.Code)
	}
	rr = serve(t, handler(store, ada()), http.MethodDelete, "/api/orbit/comments/"+bobs.ID, nil)
	if rr.Code != http.StatusNotFound {
		t.Fatalf("deleting someone else's comment: status=%d want 404", rr.Code)
	}
	if _, err := store.GetComment(context.Background(), bobs.ID); err != nil {
		t.Fatalf("bob's comment must survive a stranger's delete: %v", err)
	}

	rr = serve(t, handler(store, moderator()), http.MethodDelete, "/api/orbit/comments/"+bobs.ID, nil)
	if rr.Code != http.StatusNoContent {
		t.Fatalf("moderator delete: status=%d body=%s", rr.Code, rr.Body.String())
	}
	rr = serve(t, handler(store, ada()), http.MethodDelete, "/api/orbit/comments/"+adas.ID, nil)
	if rr.Code != http.StatusNoContent {
		t.Fatalf("own delete: status=%d body=%s", rr.Code, rr.Body.String())
	}
	if n, _ := store.CountComments(context.Background(), EntityItem, itemID); n != 0 {
		t.Fatalf("live comments=%d want 0", n)
	}
	rr = serve(t, handler(store, ada()), http.MethodDelete, "/api/orbit/comments/"+adas.ID, nil)
	if rr.Code != http.StatusNotFound {
		t.Fatalf("deleting twice: status=%d want 404", rr.Code)
	}
}

func TestSnapshotMarksTheViewersOwnCommentsAndModeration(t *testing.T) {
	store := newMemStore()
	_, _ = store.InsertComment(context.Background(), EntityItem, itemID, adaID, "", "mine")
	_, _ = store.InsertComment(context.Background(), EntityItem, itemID, bobID, "", "his")

	rr := serve(t, handler(store, ada()), http.MethodGet, orbitPath, nil)
	var snap Snapshot
	decodeBody(t, rr, &snap)
	if len(snap.Comments) != 2 || snap.CommentCount != 2 {
		t.Fatalf("comments=%d count=%d", len(snap.Comments), snap.CommentCount)
	}
	mine := 0
	for _, c := range snap.Comments {
		if c.Mine {
			mine++
		}
	}
	if mine != 1 || snap.CanModerate {
		t.Fatalf("mine=%d canModerate=%v", mine, snap.CanModerate)
	}

	rr = serve(t, handler(store, moderator()), http.MethodGet, orbitPath, nil)
	decodeBody(t, rr, &snap)
	if !snap.CanModerate {
		t.Fatal("a feedback-module admin must be told it can moderate")
	}
}

func TestModerationNeedsManageNotView(t *testing.T) {
	grantee := func(module, level string) *identitykit.Profile {
		return &identitykit.Profile{
			ID: modID, DisplayName: "Granted", AdminRole: identitykit.RoleAdmin,
			AdminModules: map[string]string{module: level},
		}
	}
	store := newMemStore()
	bobs, _ := store.InsertComment(context.Background(), EntityItem, itemID, bobID, "", "his")

	viewOnly := grantee(identitykit.ModuleFeedback, identitykit.GrantView)
	rr := serve(t, handler(store, viewOnly), http.MethodGet, orbitPath, nil)
	var snap Snapshot
	decodeBody(t, rr, &snap)
	if snap.CanModerate {
		t.Fatal("a view-only feedback grantee must not be offered moderation")
	}
	rr = serve(t, handler(store, viewOnly), http.MethodDelete, "/api/orbit/comments/"+bobs.ID, nil)
	if rr.Code != http.StatusNotFound {
		t.Fatalf("view-only delete: status=%d want 404", rr.Code)
	}
	if _, err := store.GetComment(context.Background(), bobs.ID); err != nil {
		t.Fatalf("a view-only grantee removed a learner comment: %v", err)
	}

	for _, module := range []string{identitykit.ModuleFeedback, identitykit.ModuleCommunity} {
		comment, _ := store.InsertComment(context.Background(), EntityItem, itemID, bobID, "", "again")
		manager := grantee(module, identitykit.GrantManage)
		rr = serve(t, handler(store, manager), http.MethodGet, orbitPath, nil)
		decodeBody(t, rr, &snap)
		if !snap.CanModerate {
			t.Fatalf("%s:manage must be offered moderation", module)
		}
		rr = serve(t, handler(store, manager), http.MethodDelete, "/api/orbit/comments/"+comment.ID, nil)
		if rr.Code != http.StatusNoContent {
			t.Fatalf("%s:manage delete: status=%d body=%s", module, rr.Code, rr.Body.String())
		}
	}
}

func TestCommentPagesEmitACursorOnlyWhenFull(t *testing.T) {
	store := newMemStore()
	for i := 0; i < defaultCommentsPage+3; i++ {
		_, _ = store.InsertComment(context.Background(), EntityItem, itemID, adaID, "", fmt.Sprintf("c%d", i))
	}
	h := handler(store, nil)

	rr := serve(t, h, http.MethodGet, orbitPath, nil)
	var snap Snapshot
	decodeBody(t, rr, &snap)
	if len(snap.Comments) != defaultCommentsPage || snap.NextBefore == nil || snap.NextBeforeID == "" {
		t.Fatalf("full first page must carry a cursor: n=%d next=%v", len(snap.Comments), snap.NextBefore)
	}

	rr = serve(t, h, http.MethodGet, orbitPath+"/comments?limit=5&before="+snap.NextBefore.Format(time.RFC3339Nano)+"&beforeId="+snap.NextBeforeID, nil)
	if rr.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rr.Code, rr.Body.String())
	}
	var page struct {
		Comments   []Comment  `json:"comments"`
		NextBefore *time.Time `json:"nextBefore"`
	}
	decodeBody(t, rr, &page)
	if len(page.Comments) != 3 || page.NextBefore != nil {
		t.Fatalf("short last page must not carry a cursor: n=%d next=%v", len(page.Comments), page.NextBefore)
	}

	rr = serve(t, h, http.MethodGet, orbitPath+"/comments?before=yesterday", nil)
	if rr.Code != http.StatusBadRequest {
		t.Fatalf("bad cursor status=%d", rr.Code)
	}
}

func TestMyCommentsPageOlderCommentsByCursor(t *testing.T) {
	store := newMemStore()
	for i := 0; i < defaultCommentsPage+3; i++ {
		_, _ = store.InsertComment(context.Background(), EntityItem, itemID, adaID, "", fmt.Sprintf("c%d", i))
	}
	h := handler(store, ada())
	var page struct {
		Comments     []Comment  `json:"comments"`
		NextBefore   *time.Time `json:"nextBefore"`
		NextBeforeID string     `json:"nextBeforeId"`
	}
	rr := serve(t, h, http.MethodGet, "/api/orbit/comments/mine", nil)
	decodeBody(t, rr, &page)
	if len(page.Comments) != defaultCommentsPage || page.NextBefore == nil || page.NextBeforeID == "" {
		t.Fatalf("full first page must carry a cursor: n=%d next=%v", len(page.Comments), page.NextBefore)
	}
	rr = serve(t, h, http.MethodGet, "/api/orbit/comments/mine?before="+page.NextBefore.Format(time.RFC3339Nano)+"&beforeId="+page.NextBeforeID, nil)
	page.NextBefore = nil
	decodeBody(t, rr, &page)
	if len(page.Comments) != 3 || page.NextBefore != nil || page.Comments[2].Body != "c0" {
		t.Fatalf("older page = %+v next=%v", page.Comments, page.NextBefore)
	}
}

// profiles.display_name and avatar_seed have no limit in the database, so a row
// written before the write paths were bounded can still hold megabytes. The
// snapshot is a public, uncacheable read of a page of comments and every shell's
// electrons, so one such row would be served in full to every visitor.
func TestOrbitBoundsLegacyAuthorNamesOnEveryRead(t *testing.T) {
	store := newMemStore()
	store.profiles[bobID] = Author{
		ProfileID: bobID, DisplayName: " \x00" + strings.Repeat("N", 1<<20), AvatarSeed: strings.Repeat("S", 1<<20),
	}
	ctx := context.Background()
	_ = store.UpsertReaction(ctx, EntityItem, itemID, bobID, ReactionHardToPicture)
	posted, _ := store.InsertComment(ctx, EntityItem, itemID, bobID, ReactionHardToPicture, "from before the limit")

	bounded := func(what, name, seed string) {
		t.Helper()
		if n := utf8.RuneCountInString(name); n != identitykit.MaxDisplayNameRunes || strings.ContainsAny(name, "\x00 ") {
			t.Errorf("%s: displayName has %d runes (%.20q...), want %d clean characters", what, n, name, identitykit.MaxDisplayNameRunes)
		}
		if n := utf8.RuneCountInString(seed); n != identitykit.MaxAvatarSeedRunes {
			t.Errorf("%s: avatarSeed has %d runes, want %d", what, n, identitykit.MaxAvatarSeedRunes)
		}
	}
	smallBody := func(what string, rr *httptest.ResponseRecorder) {
		t.Helper()
		if rr.Body.Len() > 16<<10 {
			t.Errorf("%s: the response is %d bytes", what, rr.Body.Len())
		}
	}

	rr := serve(t, handler(store, nil), http.MethodGet, orbitPath, nil)
	var snap Snapshot
	decodeBody(t, rr, &snap)
	if len(snap.Comments) != 1 || snap.Comments[0].Author == nil || len(snap.Electrons) != 1 {
		t.Fatalf("snapshot = %+v", snap)
	}
	bounded("snapshot comment", snap.Comments[0].Author.DisplayName, snap.Comments[0].Author.AvatarSeed)
	bounded("snapshot electron", snap.Electrons[0].DisplayName, snap.Electrons[0].AvatarSeed)
	smallBody("snapshot", rr)

	rr = serve(t, handler(store, nil), http.MethodGet, orbitPath+"/comments", nil)
	var page struct {
		Comments []Comment `json:"comments"`
	}
	decodeBody(t, rr, &page)
	if len(page.Comments) != 1 || page.Comments[0].Author == nil {
		t.Fatalf("comment page = %+v", page)
	}
	bounded("comment page", page.Comments[0].Author.DisplayName, page.Comments[0].Author.AvatarSeed)
	smallBody("comment page", rr)

	// The author gets their own comment back on write; it is the same row.
	rr = serve(t, handler(store, bob()), http.MethodPatch, "/api/orbit/comments/"+posted.ID, map[string]string{"body": "edited"})
	var edited struct {
		Comment Comment `json:"comment"`
	}
	decodeBody(t, rr, &edited)
	if edited.Comment.Author == nil {
		t.Fatalf("edit response = %s", rr.Body.String())
	}
	bounded("edited comment", edited.Comment.Author.DisplayName, edited.Comment.Author.AvatarSeed)
	smallBody("edit", rr)

	rr = serve(t, handler(store, bob()), http.MethodPost, orbitPath+"/comments", map[string]string{"body": "new"})
	var created struct {
		Comment Comment `json:"comment"`
	}
	decodeBody(t, rr, &created)
	if created.Comment.Author == nil {
		t.Fatalf("post response = %s", rr.Body.String())
	}
	bounded("posted comment", created.Comment.Author.DisplayName, created.Comment.Author.AvatarSeed)
	smallBody("post", rr)
}

func TestShellCountsAddOverflowToShownElectrons(t *testing.T) {
	electrons := []Electron{{Reaction: ReactionHardToPicture}, {Reaction: ReactionHardToPicture}, {Reaction: ReactionLocksIn}}
	counts := shellCounts(electrons, map[string]int{ReactionHardToPicture: 5})
	if counts[ReactionHardToPicture] != 7 || counts[ReactionLocksIn] != 1 {
		t.Fatalf("counts=%v want hard-to-picture=7 locks-in=1", counts)
	}
}

// Postgres rejects NUL and invalid UTF-8 in a text parameter, so either one in
// a path segment or cursor used to reach the store and come back as a 500.
func TestOrbitRejectsUnstorableEntityIDsAndCursors(t *testing.T) {
	h := handler(newMemStore(), nil)
	for _, path := range []string{
		"/api/orbit/item/ab%FFcd",
		orbitPath + "/comments?before=2026-01-01T00:00:00Z&beforeId=%FF",
		orbitPath + "/comments?before=2026-01-01T00:00:00Z&beforeId=a%00b",
	} {
		if rr := serve(t, h, http.MethodGet, path, nil); rr.Code != http.StatusBadRequest {
			t.Fatalf("%s: status=%d, want 400", path, rr.Code)
		}
	}
}

func TestArticleDiscussionRoundTrip(t *testing.T) {
	store := newMemStore()
	path := "/api/orbit/article/build-the-palace"
	rr := serve(t, handler(store, ada()), http.MethodPost, path+"/comments", map[string]any{
		"body": "The loci walk finally made sense.",
	})
	if rr.Code != http.StatusCreated {
		t.Fatalf("post status=%d body=%s", rr.Code, rr.Body.String())
	}
	rr = serve(t, handler(store, nil), http.MethodGet, path, nil)
	if rr.Code != http.StatusOK {
		t.Fatalf("read status=%d body=%s", rr.Code, rr.Body.String())
	}
	var snap Snapshot
	decodeBody(t, rr, &snap)
	if snap.EntityType != EntityArticle || snap.CommentCount != 1 || len(snap.Comments) != 1 {
		t.Fatalf("article snapshot = %+v", snap)
	}
	if got := snap.Comments[0]; got.Mine || got.Reaction != "" || got.Author == nil || got.Author.DisplayName != "Ada" {
		t.Fatalf("guest read of an article comment = %+v", got)
	}
	if rr := serve(t, handler(store, ada()), http.MethodGet, "/api/orbit/essay/build-the-palace", nil); rr.Code != http.StatusBadRequest {
		t.Fatalf("unknown entity type status=%d, want 400", rr.Code)
	}
}

func TestCommentsOnlyThreadsTakeNoVotes(t *testing.T) {
	store := newMemStore()
	ctx := context.Background()
	path := "/api/orbit/plan_template/faang-90"
	// A vote and a stamped remark from before plan templates became comments only.
	_ = store.UpsertReaction(ctx, EntityPlanTemplate, "faang-90", bobID, ReactionLocksIn)
	_, _ = store.InsertComment(ctx, EntityPlanTemplate, "faang-90", bobID, ReactionLocksIn, "old")

	if rr := serve(t, handler(store, ada()), http.MethodPut, path+"/reaction", map[string]any{
		"reaction": ReactionLocksIn,
	}); rr.Code != http.StatusBadRequest {
		t.Fatalf("PUT reaction on a plan template: status=%d, want 400", rr.Code)
	}
	if rr := serve(t, handler(store, ada()), http.MethodPost, path+"/comments", map[string]any{
		"body": "Week two is the hard one.", "reaction": ReactionLocksIn,
	}); rr.Code != http.StatusBadRequest {
		t.Fatalf("POST comment with a vote: status=%d, want 400", rr.Code)
	}
	rr := serve(t, handler(store, bob()), http.MethodPost, path+"/comments", map[string]any{
		"body": "Week two is the hard one.",
	})
	if rr.Code != http.StatusCreated {
		t.Fatalf("POST comment: status=%d body=%s", rr.Code, rr.Body.String())
	}
	var posted struct {
		Comment Comment      `json:"comment"`
		Levels  []LevelCount `json:"levels"`
		Mine    *string      `json:"mine"`
	}
	decodeBody(t, rr, &posted)
	if posted.Comment.Reaction != "" || posted.Mine != nil || levelCount(posted.Levels, ReactionLocksIn) != 0 {
		t.Fatalf("a comments-only post carried a vote: %+v", posted)
	}

	rr = serve(t, handler(store, bob()), http.MethodGet, path, nil)
	var snap Snapshot
	decodeBody(t, rr, &snap)
	if snap.Mine != nil || len(snap.Electrons) != 0 || levelCount(snap.Levels, ReactionLocksIn) != 0 {
		t.Fatalf("snapshot exposed votes on a comments-only thread: %+v", snap)
	}
	for _, c := range snap.Comments {
		if c.Reaction != "" {
			t.Fatalf("comment %q kept its vote stamp", c.Body)
		}
	}
	// Clearing a vote cast before the change stays possible.
	if rr := serve(t, handler(store, bob()), http.MethodDelete, path+"/reaction", nil); rr.Code != http.StatusOK {
		t.Fatalf("DELETE legacy reaction: status=%d", rr.Code)
	}
	if OffersReactions(EntityItem) != true || OffersReactions(EntityMemoryRoom) != true || OffersReactions(EntityArticle) {
		t.Fatal("OffersReactions drifted from the comments-only list")
	}
}

// A vote or a comment on an id the catalog does not show (a made-up item, a
// draft article) is refused before anything is stored: the vote table is keyed
// per entity, so without the check a script could grow it without bound.
func TestWritesToAnEntityTheCatalogDoesNotShowAreRefused(t *testing.T) {
	store := newMemStore()
	store.hidden = map[string]bool{
		key(EntityItem, "made-up-1"):     true,
		key(EntityArticle, "next-draft"): true,
	}
	if rr := serve(t, handler(store, ada()), http.MethodPut, "/api/orbit/item/made-up-1/reaction", map[string]any{
		"reaction": ReactionLocksIn,
	}); rr.Code != http.StatusNotFound {
		t.Fatalf("reaction on a made-up item: status=%d, want 404", rr.Code)
	}
	if rr := serve(t, handler(store, ada()), http.MethodPost, "/api/orbit/item/made-up-1/comments", map[string]any{
		"body": "first", "reaction": ReactionLocksIn,
	}); rr.Code != http.StatusNotFound {
		t.Fatalf("comment on a made-up item: status=%d, want 404", rr.Code)
	}
	if rr := serve(t, handler(store, ada()), http.MethodPost, "/api/orbit/article/next-draft/comments", map[string]any{
		"body": "seeded early",
	}); rr.Code != http.StatusNotFound {
		t.Fatalf("comment on a draft article: status=%d, want 404", rr.Code)
	}
	if len(store.reactions) != 0 || len(store.comments) != 0 {
		t.Fatalf("a refused write was stored: reactions=%v comments=%d", store.reactions, len(store.comments))
	}
	if rr := serve(t, handler(store, ada()), http.MethodPut, "/api/orbit/item/"+itemID+"/reaction", map[string]any{
		"reaction": ReactionLocksIn,
	}); rr.Code != http.StatusOK {
		t.Fatalf("reaction on a catalog item: status=%d body=%s", rr.Code, rr.Body.String())
	}
}
