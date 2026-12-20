package learning

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type walletMailRecorder struct {
	sent chan struct {
		to   string
		data WalletMail
	}
}

func newWalletMailRecorder() *walletMailRecorder {
	return &walletMailRecorder{sent: make(chan struct {
		to   string
		data WalletMail
	}, 4)}
}

func (r *walletMailRecorder) Available() bool { return true }

func (r *walletMailRecorder) SendNotification(_ context.Context, to string, data WalletMail) error {
	r.sent <- struct {
		to   string
		data WalletMail
	}{to, data}
	return nil
}

// walletRecipients stands in for the profile gates (WalletMailRecipient).
type walletRecipients struct {
	Store
	email string
	ok    bool
	err   error
}

func (s walletRecipients) WalletMailRecipient(context.Context, string) (string, string, bool, error) {
	return s.email, "tok-123", s.ok, s.err
}

// walletMailHandler wires a proved, subscribed address and an API origin, so
// only the spend itself decides whether a notice goes out.
func walletMailHandler(t *testing.T, rec *walletMailRecorder) *Handler {
	t.Helper()
	t.Setenv("API_PUBLIC_URL", "https://api.example.com/")
	h := &Handler{repo: walletRecipients{email: "ada@example.com", ok: true}}
	h.SetWalletMailer(rec)
	return h
}

func awaitWalletMail(t *testing.T, r *walletMailRecorder) (string, WalletMail) {
	t.Helper()
	select {
	case got := <-r.sent:
		return got.to, got.data
	case <-time.After(2 * time.Second):
		t.Fatal("no wallet-empty mail was sent")
		return "", WalletMail{}
	}
}

func assertNoWalletMail(t *testing.T, r *walletMailRecorder) {
	t.Helper()
	select {
	case got := <-r.sent:
		t.Fatalf("unexpected wallet-empty mail to %s", got.to)
	case <-time.After(150 * time.Millisecond):
	}
}

// A successful spend can never take the balance negative — an insufficient
// balance fails the spend instead — so "balance == 0 after a spend that was
// not a replay" is precisely, and only, the moment the wallet went from
// something to nothing. This is the whole contract; everything else must NOT
// send.
func TestNotifyIfWalletJustEmptiedFiresOnlyOnTheMomentItGoesEmpty(t *testing.T) {
	periodEnd := time.Date(2026, 10, 1, 0, 0, 0, 0, time.UTC)
	p := &identitykit.Profile{ID: "p1", Email: "ada@example.com", DisplayName: "Ada"}

	t.Run("fires exactly once when a spend lands the balance on zero", func(t *testing.T) {
		rec := newWalletMailRecorder()
		h := walletMailHandler(t, rec)

		h.notifyIfWalletJustEmptied(context.Background(), p, entitlement.TokenSpendResult{
			Balance: 0, PeriodEnd: periodEnd,
		})

		to, data := awaitWalletMail(t, rec)
		if to != "ada@example.com" {
			t.Fatalf("to = %q", to)
		}
		if data.Title != "You are out of learn tokens for this month" {
			t.Fatalf("title = %q", data.Title)
		}
		if !strings.Contains(data.Message, "Hi Ada,") {
			t.Fatalf("message lacks the greeting: %q", data.Message)
		}
		if !strings.Contains(data.Message, "refill on October 1") {
			t.Fatalf("message lacks the refill date: %q", data.Message)
		}
	})

	t.Run("says next month rather than guessing when the period end is unknown", func(t *testing.T) {
		rec := newWalletMailRecorder()
		h := walletMailHandler(t, rec)

		h.notifyIfWalletJustEmptied(context.Background(), p, entitlement.TokenSpendResult{Balance: 0})
		h.WaitNotifications()
		if len(rec.sent) != 1 {
			t.Fatal("WaitNotifications returned before the mail was sent")
		}

		_, data := awaitWalletMail(t, rec)
		if !strings.Contains(data.Message, "refill next month") {
			t.Fatalf("message = %q", data.Message)
		}
	})

	t.Run("stays quiet while a positive balance remains", func(t *testing.T) {
		rec := newWalletMailRecorder()
		h := walletMailHandler(t, rec)

		h.notifyIfWalletJustEmptied(context.Background(), p, entitlement.TokenSpendResult{
			Balance: 40, PeriodEnd: periodEnd,
		})
		assertNoWalletMail(t, rec)
	})

	t.Run("does not re-send for a replayed spend that was already at zero", func(t *testing.T) {
		rec := newWalletMailRecorder()
		h := walletMailHandler(t, rec)

		h.notifyIfWalletJustEmptied(context.Background(), p, entitlement.TokenSpendResult{
			Balance: 0, AlreadyUnlocked: true, PeriodEnd: periodEnd,
		})
		assertNoWalletMail(t, rec)
	})

	t.Run("never tells an unlimited plan it is out of anything", func(t *testing.T) {
		rec := newWalletMailRecorder()
		h := walletMailHandler(t, rec)

		h.notifyIfWalletJustEmptied(context.Background(), p, entitlement.TokenSpendResult{
			Unlimited: true, Balance: entitlementkit.Unlimited,
		})
		assertNoWalletMail(t, rec)
	})

	t.Run("needs an address to notify", func(t *testing.T) {
		rec := newWalletMailRecorder()
		h := walletMailHandler(t, rec)

		h.notifyIfWalletJustEmptied(context.Background(),
			&identitykit.Profile{ID: "p2", Email: "  "},
			entitlement.TokenSpendResult{Balance: 0})
		assertNoWalletMail(t, rec)
	})

	t.Run("does nothing with no mailer wired", func(t *testing.T) {
		h := &Handler{}
		// SetWalletMailer never called: rolling-deploy-safe disabled default.
		h.notifyIfWalletJustEmptied(context.Background(), p, entitlement.TokenSpendResult{Balance: 0})
	})
}

func TestNotifyIfWalletLowFiresOnTheCrossingOnly(t *testing.T) {
	periodEnd := time.Date(2026, 10, 1, 0, 0, 0, 0, time.UTC)
	p := &identitykit.Profile{ID: "p1", Email: "ada@example.com", DisplayName: "Ada"}

	t.Run("fires when a spend first crosses a tenth of the allowance", func(t *testing.T) {
		rec := newWalletMailRecorder()
		h := walletMailHandler(t, rec)

		h.notifyIfWalletLow(context.Background(), p, entitlement.TokenSpendResult{
			Cost: 1, Balance: 100, Allowance: 1000, PeriodEnd: periodEnd,
		})

		to, data := awaitWalletMail(t, rec)
		if to != "ada@example.com" {
			t.Fatalf("to = %q", to)
		}
		if data.Title != "Your learn token wallet is running low" {
			t.Fatalf("title = %q", data.Title)
		}
		if !strings.Contains(data.Message, "100 learn tokens") {
			t.Fatalf("message = %q", data.Message)
		}
		if !strings.Contains(data.Message, "still covers another at the price you just paid") {
			t.Fatalf("message = %q", data.Message)
		}
		if strings.Contains(data.Message, "still opens problems") {
			t.Fatalf("message = %q", data.Message)
		}
		if !strings.Contains(data.Message, "refill on October 1") {
			t.Fatalf("message = %q", data.Message)
		}
	})

	t.Run("stays quiet for a later spend that is already under the line", func(t *testing.T) {
		rec := newWalletMailRecorder()
		h := walletMailHandler(t, rec)
		h.notifyIfWalletLow(context.Background(), p, entitlement.TokenSpendResult{
			Cost: 1, Balance: 99, Allowance: 1000, PeriodEnd: periodEnd,
		})
		assertNoWalletMail(t, rec)
	})

	t.Run("names a leftover that cannot cover the price just paid", func(t *testing.T) {
		data := walletLowMail("Ada", entitlement.TokenSpendResult{
			Cost: 4, Balance: 1, Allowance: 1000, PeriodEnd: periodEnd,
		})
		if !strings.Contains(data.Message, "1 learn token left this month, which cannot cover another at that price") {
			t.Fatalf("message = %q", data.Message)
		}
		if strings.Contains(data.Message, "still opens problems") {
			t.Fatalf("message = %q", data.Message)
		}
	})

	t.Run("does not steal the empty-wallet moment", func(t *testing.T) {
		rec := newWalletMailRecorder()
		h := walletMailHandler(t, rec)
		h.notifyIfWalletLow(context.Background(), p, entitlement.TokenSpendResult{
			Cost: 1, Balance: 0, Allowance: 1000, PeriodEnd: periodEnd,
		})
		assertNoWalletMail(t, rec)
	})
}

// The notices pitch Pro, so they take the Learn lifecycle mail's gates: a
// password sign-up with someone else's address, or a learner who unsubscribed,
// gets nothing, and every notice carries the one-click opt-out.
func TestWalletMailGoesOnlyToAProvedSubscribedAddress(t *testing.T) {
	p := &identitykit.Profile{ID: "p1", Email: "ada@example.com", DisplayName: "Ada"}
	empty := entitlement.TokenSpendResult{Balance: 0}
	low := entitlement.TokenSpendResult{Cost: 1, Balance: 100, Allowance: 1000}

	t.Run("carries the unsubscribe link", func(t *testing.T) {
		rec := newWalletMailRecorder()
		h := walletMailHandler(t, rec)
		h.notifyIfWalletLow(context.Background(), p, low)
		_, data := awaitWalletMail(t, rec)
		if data.UnsubscribeURL != "https://api.example.com/api/learning-drip/unsubscribe?token=tok-123" {
			t.Fatalf("unsubscribe = %q", data.UnsubscribeURL)
		}
	})

	t.Run("stays quiet for an unproved or unsubscribed address", func(t *testing.T) {
		rec := newWalletMailRecorder()
		h := walletMailHandler(t, rec)
		h.repo = walletRecipients{}
		h.notifyIfWalletJustEmptied(context.Background(), p, empty)
		h.notifyIfWalletLow(context.Background(), p, low)
		assertNoWalletMail(t, rec)
	})

	t.Run("stays quiet when the gates cannot be read", func(t *testing.T) {
		rec := newWalletMailRecorder()
		h := walletMailHandler(t, rec)
		h.repo = walletRecipients{email: "ada@example.com", ok: true, err: errors.New("db down")}
		h.notifyIfWalletJustEmptied(context.Background(), p, empty)
		assertNoWalletMail(t, rec)
	})

	t.Run("sends nothing without an API origin for the link", func(t *testing.T) {
		rec := newWalletMailRecorder()
		h := walletMailHandler(t, rec)
		t.Setenv("API_PUBLIC_URL", "")
		h.notifyIfWalletJustEmptied(context.Background(), p, empty)
		assertNoWalletMail(t, rec)
	})

	t.Run("sends nothing without a store to check", func(t *testing.T) {
		rec := newWalletMailRecorder()
		t.Setenv("API_PUBLIC_URL", "https://api.example.com")
		h := &Handler{}
		h.SetWalletMailer(rec)
		h.notifyIfWalletJustEmptied(context.Background(), p, empty)
		assertNoWalletMail(t, rec)
	})
}

func TestWalletMailRecipientAppliesTheDripGatesAgainstPostgres(t *testing.T) {
	repo, pool, ownerID := rewardEvidenceTestOwner(t)
	ctx := context.Background()
	if _, err := pool.Exec(ctx, `
update public.profiles set email = 'wallet-' || id::text || '@example.com' where id = $1::uuid`,
		ownerID); err != nil {
		t.Fatal(err)
	}
	if _, _, ok, err := repo.WalletMailRecipient(ctx, ownerID); err != nil || ok {
		t.Fatalf("unproved address: ok=%v err=%v, want no recipient", ok, err)
	}
	if _, err := pool.Exec(ctx, `
update public.profiles set email_verified_at = now() where id = $1::uuid`, ownerID); err != nil {
		t.Fatal(err)
	}
	email, token, ok, err := repo.WalletMailRecipient(ctx, ownerID)
	if err != nil || !ok || !strings.HasPrefix(email, "wallet-") || len(token) != 64 {
		t.Fatalf("proved address: email=%q token=%q ok=%v err=%v", email, token, ok, err)
	}
	if _, again, _, _ := repo.WalletMailRecipient(ctx, ownerID); again != token {
		t.Fatalf("token changed between notices: %q then %q", token, again)
	}
	if _, err := pool.Exec(ctx, `
update public.learning_drip_preferences set opted_out_at = now() where profile_id = $1::uuid`,
		ownerID); err != nil {
		t.Fatal(err)
	}
	if _, _, ok, err := repo.WalletMailRecipient(ctx, ownerID); err != nil || ok {
		t.Fatalf("unsubscribed: ok=%v err=%v, want no recipient", ok, err)
	}
}
