package admin

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgconn"
)

type compInviteExecRecorder struct {
	statements []string
	args       []any
	fail       bool
}

func (r *compInviteExecRecorder) Exec(_ context.Context, sql string, args ...any) (pgconn.CommandTag, error) {
	r.statements = append(r.statements, sql)
	r.args = append(r.args, args...)
	if r.fail {
		return pgconn.CommandTag{}, errors.New("boom")
	}
	return pgconn.CommandTag{}, nil
}

func TestEraseUnclaimedCompInvitationsByEmail(t *testing.T) {
	for _, want := range []string{
		"update platform.comp_invitations", "email = ''", "token_hash = null",
		"revoked_at = coalesce(revoked_at, now())", "redeemed_at is null",
		"lower(email) = lower(btrim($1))",
	} {
		if !strings.Contains(unclaimedCompInvitationsByEmailSQL, want) {
			t.Fatalf("unclaimed invitation scrub lacks %q", want)
		}
	}
	rec := &compInviteExecRecorder{}
	if err := EraseUnclaimedCompInvitationsByEmail(context.Background(), rec, "  Ada@Example.com "); err != nil {
		t.Fatal(err)
	}
	if len(rec.statements) != 1 || len(rec.args) != 1 || rec.args[0] != "ada@example.com" {
		t.Fatalf("statements=%v args=%v", rec.statements, rec.args)
	}
	if err := EraseUnclaimedCompInvitationsByEmail(context.Background(), rec, "   "); err != nil {
		t.Fatal(err)
	}
	if len(rec.statements) != 1 {
		t.Fatalf("blank email should not execute SQL, got %d statements", len(rec.statements))
	}
	if err := EraseUnclaimedCompInvitationsByEmail(context.Background(), &compInviteExecRecorder{fail: true}, "ada@example.com"); err == nil {
		t.Fatal("failed scrub must return an error")
	}
}
