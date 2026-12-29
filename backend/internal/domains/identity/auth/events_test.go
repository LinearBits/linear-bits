package auth

import (
	"context"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// Extension modules learn about new accounts from AccountCreated. Provider,
// phone, and wallet sign-ins announce only the sign-in that created the
// account, whether or not it has an email; the welcome mail no longer
// publishes, so nothing is announced twice.
func TestAnnounceCreatedAccountPublishesOnlyNewAccounts(t *testing.T) {
	h, _ := welcomeHandler()
	bus := domainevents.New(domainevents.Options{})
	t.Cleanup(func() { bus.Close(time.Second) })
	WithEventBus(bus)(h)

	var mu sync.Mutex
	var got []domainevents.Event[domainevents.AccountCreatedPayload]
	domainevents.Subscribe(bus, domainevents.AccountCreated, "test", func(_ context.Context, e domainevents.Event[domainevents.AccountCreatedPayload]) {
		mu.Lock()
		defer mu.Unlock()
		got = append(got, e)
	})

	h.announceCreatedAccount(context.Background(), &identitykit.Profile{ID: "returning", Email: "a@example.com"}, false)
	h.announceCreatedAccount(context.Background(), &identitykit.Profile{ID: "no-email"}, true)
	h.announceCreatedAccount(context.Background(), nil, true)
	h.welcomeCreatedAccount(context.Background(), &identitykit.Profile{ID: "welcomed", Email: "w@example.com"}, true)
	bus.Wait()

	if len(got) != 1 || got[0].ProfileID != "no-email" || got[0].Payload.Method != "provider" {
		t.Fatalf("events = %+v, want one AccountCreated for the new account", got)
	}
}
