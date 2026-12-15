package games

import (
	"net/http"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestAcceptFriendSettlesPendingRequest(t *testing.T) {
	me := "11111111-1111-4111-8111-111111111111"
	requester := "22222222-2222-4222-8222-222222222222"
	store := &fakeStore{pendingFriends: map[string]string{requester: me}}
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: me}})

	rec := serveGames(t, h, "POST", "/api/friends/"+requester+"/accept", "")
	if rec.Code != http.StatusNoContent {
		t.Fatalf("status = %d, want 204: %s", rec.Code, rec.Body.String())
	}
	if len(store.accepted) != 1 || store.accepted[0] != requester {
		t.Fatalf("accepted = %v, want [%s]", store.accepted, requester)
	}
	// The reciprocal row is what makes the friendship visible from this side.
	if store.addFriend.profileID != me || store.addFriend.friendID != requester ||
		store.addFriend.status != "accepted" {
		t.Fatalf("reciprocal row = %+v", store.addFriend)
	}
}

func TestDeclineFriendRemovesPendingRequest(t *testing.T) {
	me := "11111111-1111-4111-8111-111111111111"
	requester := "22222222-2222-4222-8222-222222222222"
	store := &fakeStore{pendingFriends: map[string]string{requester: me}}
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: me}})

	rec := serveGames(t, h, "POST", "/api/friends/"+requester+"/decline", "")
	if rec.Code != http.StatusNoContent {
		t.Fatalf("status = %d, want 204", rec.Code)
	}
	if len(store.declined) != 1 {
		t.Fatalf("declined = %v", store.declined)
	}
	if store.addCalls != 0 {
		t.Fatal("declining must not create a friendship row")
	}
}

func TestAcceptFriendWithoutPendingRequestIsNotFound(t *testing.T) {
	me := "11111111-1111-4111-8111-111111111111"
	stranger := "33333333-3333-4333-8333-333333333333"
	store := &fakeStore{}
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: me}})

	rec := serveGames(t, h, "POST", "/api/friends/"+stranger+"/accept", "")
	if rec.Code != http.StatusNotFound {
		t.Fatalf("status = %d, want 404", rec.Code)
	}
	if store.addCalls != 0 {
		t.Fatal("a friendship was created without a pending request")
	}
}

func TestAcceptFriendRejectsAnonymous(t *testing.T) {
	store := &fakeStore{pendingFriends: map[string]string{"req": "guest"}}
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "guest", IsAnonymous: true}})

	if rec := serveGames(t, h, "POST", "/api/friends/req/accept", ""); rec.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401", rec.Code)
	}
}

func TestAcceptFriendRejectsMalformedRequesterID(t *testing.T) {
	me := "11111111-1111-4111-8111-111111111111"
	store := &fakeStore{}
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: me}})

	for _, action := range []string{"accept", "decline"} {
		rec := serveGames(t, h, "POST", "/api/friends/not-a-uuid/"+action, "")
		if rec.Code != http.StatusBadRequest {
			t.Fatalf("%s status = %d, want 400", action, rec.Code)
		}
	}
	if len(store.accepted) != 0 || len(store.declined) != 0 {
		t.Fatal("a malformed requester id reached the store")
	}
}
