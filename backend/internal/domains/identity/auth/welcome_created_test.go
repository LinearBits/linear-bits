package auth

import (
	"context"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/mail"
)

// welcomeSender satisfies the mail deliverer and records every send on a
// channel, because the welcome goes out on a goroutine.
type welcomeSender struct{ sent chan string }

func (s *welcomeSender) Available() bool { return true }

func (s *welcomeSender) Send(_ context.Context, to, subject, htmlBody string) error {
	s.sent <- to + "|" + subject + "|" + htmlBody
	return nil
}

func welcomeHandler() (*Handler, *welcomeSender) {
	sender := &welcomeSender{sent: make(chan string, 4)}
	return &Handler{mail: mail.NewService(sender, mail.Config{From: "hello@example.com"}), platformAdminEmail: config.LoadPlatformAdmin().Email}, sender
}

func awaitSend(t *testing.T, sender *welcomeSender) string {
	t.Helper()
	select {
	case got := <-sender.sent:
		return got
	case <-time.After(2 * time.Second):
		t.Fatal("no welcome mail was sent")
		return ""
	}
}

func assertNoSend(t *testing.T, sender *welcomeSender) {
	t.Helper()
	select {
	case got := <-sender.sent:
		t.Fatalf("unexpected welcome mail: %s", got)
	case <-time.After(150 * time.Millisecond):
	}
}

// The welcome used to reach password sign-ups only. A provider sign-in that
// creates the account is the same moment and gets the same mail — and only
// then: a returning member, or one linking a second provider, is not new.
func TestWelcomeCreatedAccountFollowsTheServersCreatedVerdict(t *testing.T) {
	h, sender := welcomeHandler()
	p := &identitykit.Profile{ID: "p1", Email: "ada@example.com", DisplayName: "Ada"}

	h.welcomeCreatedAccount(context.Background(), p, false)
	assertNoSend(t, sender)

	h.welcomeCreatedAccount(context.Background(), p, true)
	got := awaitSend(t, sender)
	if !strings.HasPrefix(got, "ada@example.com|Welcome to LinearBits|") {
		t.Fatalf("welcome = %q", got)
	}
	if !strings.Contains(got, "Hi Ada,") || !strings.Contains(got, "a few times a day") {
		t.Fatalf("welcome body lacks the greeting or the daily-runs line: %q", got)
	}
	// The token economy is gone (migration 270); the welcome must not promise it.
	if strings.Contains(got, "learn tokens") {
		t.Fatalf("welcome body still promises learn tokens: %q", got)
	}
}

func TestWelcomeCreatedAccountNeedsAnAddress(t *testing.T) {
	h, sender := welcomeHandler()
	// A provider that did not verify an email leaves the profile without one.
	h.welcomeCreatedAccount(context.Background(), &identitykit.Profile{ID: "p2", Email: "  "}, true)
	h.welcomeCreatedAccount(context.Background(), nil, true)
	assertNoSend(t, sender)
}
