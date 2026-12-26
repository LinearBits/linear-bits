//go:build integration

package auth

import (
	"context"
	"errors"
	"fmt"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func uniqueWalletIdentity(salt int) ExternalIdentity {
	return ExternalIdentity{
		Provider: "wallet",
		Subject:  fmt.Sprintf("0x%040x", time.Now().UnixNano()+int64(salt)),
	}
}

// With sign-ups paused, resolveIdentityTx must refuse exactly the two cases
// that make somebody a member for the first time — a brand-new profile and a
// guest upgrade — and nothing that a member already holding an account does.
func TestSignupsPausedRefusesOnlyFirstTimeMembership(t *testing.T) {
	ctx, repo, _, pool := authProviderTestRepos(t)
	paused := identitykit.WithSignupsPaused(ctx)
	var cleanup []string
	t.Cleanup(func() {
		for _, id := range cleanup {
			_, _ = pool.Exec(context.Background(), `delete from identity.users where id = $1`, id)
		}
	})
	countIdentity := func(identity ExternalIdentity) int {
		var n int
		if err := pool.QueryRow(ctx, `select count(*) from identity.auth_identities where provider = $1 and provider_subject = $2`,
			identity.Provider, identity.Subject).Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n
	}

	fresh := uniqueWalletIdentity(1)
	if _, _, err := repo.AuthenticateExternalIdentity(paused, fresh, ""); !errors.Is(err, identitykit.ErrSignupsPaused) {
		t.Fatalf("new identity with sign-ups paused: err=%v, want ErrSignupsPaused", err)
	}
	if countIdentity(fresh) != 0 {
		t.Fatal("a refused first sign-in still stored its identity")
	}

	guest, err := repo.CreateGuest(ctx)
	if err != nil {
		t.Fatal(err)
	}
	cleanup = append(cleanup, guest.ProfileID)
	upgrade := uniqueWalletIdentity(2)
	if _, _, err := repo.AuthenticateExternalIdentity(paused, upgrade, guest.ProfileID); !errors.Is(err, identitykit.ErrSignupsPaused) {
		t.Fatalf("guest upgrade with sign-ups paused: err=%v, want ErrSignupsPaused", err)
	}
	if still, err := repo.ProfileByID(ctx, guest.ProfileID); err != nil || still == nil || !still.IsAnonymous {
		t.Fatalf("a refused upgrade changed the guest: %+v, %v", still, err)
	}

	member := uniqueWalletIdentity(3)
	joined, created, err := repo.AuthenticateExternalIdentity(ctx, member, "")
	if err != nil || !created {
		t.Fatalf("control sign-up with sign-ups on: created=%t err=%v", created, err)
	}
	cleanup = append(cleanup, joined.ID)

	again, created, err := repo.AuthenticateExternalIdentity(paused, member, "")
	if err != nil || created || again == nil || again.ID != joined.ID {
		t.Fatalf("returning member with sign-ups paused: profile=%+v created=%t err=%v", again, created, err)
	}

	linked := uniqueWalletIdentity(4)
	same, created, err := repo.AuthenticateExternalIdentity(paused, linked, joined.ID)
	if err != nil || created || same == nil || same.ID != joined.ID {
		t.Fatalf("member linking a provider with sign-ups paused: profile=%+v created=%t err=%v", same, created, err)
	}
}
