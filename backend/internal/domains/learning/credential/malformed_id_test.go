package credential

import (
	"bytes"
	"context"
	"log/slog"
	"net/http"
	"strings"
	"testing"
)

const validActorID = "11111111-1111-4111-8111-111111111111"

// The credential id arrives in the URL, so it is client input: a malformed one is
// a credential that does not exist, not a server fault. These run the real
// Repository with no database at all, which also proves the id is rejected
// before any query is attempted.

func TestRevokeAndRotateSlugTreatAMalformedIDAsNotFound(t *testing.T) {
	repo := NewRepository(nil)
	for _, id := range []string{"not-a-uuid", "local-credential-1", "", "1234", strings.Repeat("a", 500)} {
		revoked, found, err := repo.Revoke(context.Background(), id, validActorID, "mistake")
		if err != nil || found || revoked != nil {
			t.Errorf("Revoke(%q) = %v, %v, %v; want nil, false, nil", id, revoked, found, err)
		}
		cred, found, err := repo.RotateSlug(context.Background(), id, validActorID, "new-slug")
		if err != nil || found || cred != nil {
			t.Errorf("RotateSlug(%q) = %v, %v, %v; want nil, false, nil", id, cred, found, err)
		}
	}
}

// What the caller sees: 404, and nothing logged at error level. An error log
// fans out to the error tracker, so a loop of bad ids would otherwise be a stream
// of alerts about requests that did nothing wrong on the server's side.
func TestMalformedCredentialIDIsA404WithoutAnErrorLog(t *testing.T) {
	var logs bytes.Buffer
	previous := slog.Default()
	slog.SetDefault(slog.New(slog.NewTextHandler(&logs, &slog.HandlerOptions{Level: slog.LevelDebug})))
	t.Cleanup(func() { slog.SetDefault(previous) })

	h := signedInHandler(t, NewRepository(nil))
	for _, route := range []string{"revoke", "rotate-slug"} {
		rec := do(h, http.MethodPost, "/api/credentials/not-a-uuid/"+route, `{}`)
		if rec.Code != http.StatusNotFound {
			t.Errorf("POST /api/credentials/not-a-uuid/%s = %d, want 404 (body %s)", route, rec.Code, rec.Body.String())
		}
	}
	if strings.Contains(logs.String(), "level=ERROR") {
		t.Errorf("a malformed id was logged as a server error:\n%s", logs.String())
	}
}

// The attest route takes the interview id from the URL the same way, and used to
// fail the same way: the host sees "no ended interview session", like any other
// id that is not theirs, rather than a server error.
func TestMalformedInterviewIDOnAttestIsNotAServerError(t *testing.T) {
	var logs bytes.Buffer
	previous := slog.Default()
	slog.SetDefault(slog.New(slog.NewTextHandler(&logs, &slog.HandlerOptions{Level: slog.LevelDebug})))
	t.Cleanup(func() { slog.SetDefault(previous) })

	in, timeline, found, err := NewRepository(nil).GetInterviewForAttest(context.Background(), "not-a-uuid", validActorID)
	if err != nil || found || in != nil || timeline != nil {
		t.Fatalf("GetInterviewForAttest = %v, %v, %v, %v; want nil, nil, false, nil", in, timeline, found, err)
	}

	h := signedInHandler(t, NewRepository(nil))
	rec := do(h, http.MethodPost, "/api/interviews/not-a-uuid/attest",
		`{"holderProfileId":"22222222-2222-4222-8222-222222222222"}`)
	if rec.Code != http.StatusConflict {
		t.Errorf("POST /api/interviews/not-a-uuid/attest = %d, want 409 (body %s)", rec.Code, rec.Body.String())
	}
	if strings.Contains(logs.String(), "level=ERROR") {
		t.Errorf("a malformed id was logged as a server error:\n%s", logs.String())
	}
}
