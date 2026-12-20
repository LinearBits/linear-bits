package auth

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/mail"
)

type resetDeliverySender struct{ send func() error }

func (s resetDeliverySender) Available() bool { return true }
func (s resetDeliverySender) Send(context.Context, string, string, string) error {
	return s.send()
}

type resetDeliveryStore struct {
	*mockAuthStore
	settled chan struct{}
}

func (s *resetDeliveryStore) InvalidatePasswordResetTokens(ctx context.Context, id string) error {
	err := s.mockAuthStore.InvalidatePasswordResetTokens(ctx, id)
	close(s.settled)
	return err
}

func (s *resetDeliveryStore) MarkPasswordResetTokenUsed(ctx context.Context, id string) (bool, error) {
	used, err := s.mockAuthStore.MarkPasswordResetTokenUsed(ctx, id)
	close(s.settled)
	return used, err
}

func TestFailedResetDeliveryOnlyRevokesItsOwnToken(t *testing.T) {
	for _, newerRequest := range []bool{false, true} {
		name := "failed token revoked"
		if newerRequest {
			name = "newer delivered link remains valid"
		}
		t.Run(name, func(t *testing.T) {
			store := &resetDeliveryStore{mockAuthStore: newMockAuthStore(), settled: make(chan struct{})}
			const email = "reset-delivery@example.com"
			const profileID = "reset-profile"
			store.byEmail[email] = &identitykit.Profile{ID: profileID, Email: email}
			store.hashes[email] = "existing-password-hash"
			newerHash := hashPasswordResetToken("newer-successful-delivery")
			sender := resetDeliverySender{send: func() error {
				if newerRequest {
					_, err := store.ReplacePasswordResetToken(context.Background(), profileID, newerHash, "", time.Now().Add(time.Hour))
					if err != nil {
						return err
					}
				}
				return errors.New("first delivery failed after the later request completed")
			}}
			h := &Handler{profiles: store, mail: mail.NewService(sender, mail.Config{
				From: "hello@example.com", AppBaseURL: "https://example.com",
			})}
			t.Cleanup(func() { h.ensurePasswordResetLimiters().close() })
			rec := httptest.NewRecorder()
			h.handleForgotPassword(rec, httptest.NewRequest(http.MethodPost, "/api/auth/forgot-password", strings.NewReader(`{"email":"`+email+`"}`)))
			if rec.Code != http.StatusOK {
				t.Fatalf("forgot password status = %d", rec.Code)
			}
			select {
			case <-store.settled:
			case <-time.After(2 * time.Second):
				t.Fatal("failed delivery was not handled")
			}
			for hash, token := range store.tokens {
				if hash == newerHash {
					if token.UsedAt != nil {
						t.Fatal("older mail failure revoked the newer reset link")
					}
				} else if token.UsedAt == nil {
					t.Fatal("failed delivery left its reset token valid")
				}
			}
		})
	}
}

// The client has already been told the link is on its way, so shutdown waits
// for the send instead of closing the database under it.
func TestWaitNotificationsCoversAResetMailInFlight(t *testing.T) {
	store := newMockAuthStore()
	const email = "reset-drain@example.com"
	store.byEmail[email] = &identitykit.Profile{ID: "reset-drain", Email: email}
	store.hashes[email] = "existing-password-hash"
	sending, release := make(chan struct{}), make(chan struct{})
	h := &Handler{profiles: store, mail: mail.NewService(resetDeliverySender{send: func() error {
		close(sending)
		<-release
		return nil
	}}, mail.Config{From: "hello@example.com", AppBaseURL: "https://example.com"})}
	t.Cleanup(func() { h.ensurePasswordResetLimiters().close() })
	rec := httptest.NewRecorder()
	h.handleForgotPassword(rec, httptest.NewRequest(http.MethodPost, "/api/auth/forgot-password", strings.NewReader(`{"email":"`+email+`"}`)))
	<-sending

	done := make(chan struct{})
	go func() { h.WaitNotifications(); close(done) }()
	select {
	case <-done:
		t.Fatal("WaitNotifications returned while the reset mail was still being sent")
	case <-time.After(50 * time.Millisecond):
	}
	close(release)
	select {
	case <-done:
	case <-time.After(2 * time.Second):
		t.Fatal("WaitNotifications did not return after the send finished")
	}
}
