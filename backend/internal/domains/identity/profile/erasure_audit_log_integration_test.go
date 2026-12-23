//go:build integration

package profile

import (
	"errors"
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// The audit log refuses changes from the server's own role. Erasing an account
// runs as that role, so every rule for the log has to be one its trigger lets
// through. Everything here is rolled back, the role included.
func TestErasureClearsTheAuditLogAsTheServersRole(t *testing.T) {
	e := newErasureEnv(t)
	tx, err := e.pool.Begin(e.ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = tx.Rollback(e.ctx) }()
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := tx.Exec(e.ctx, sql, args...); err != nil {
			t.Fatalf("%v\n%s", err, sql)
		}
	}

	var person string
	if err := tx.QueryRow(e.ctx, `insert into public.profiles (email) values ('erasure-audit-log@example.test') returning id::text`).Scan(&person); err != nil {
		t.Fatal(err)
	}
	comment := fmt.Sprintf(`{"profileId": %q, "authorEmail": "a@example.test", "authorName": "Ann", "body": "hello"}`, person)
	tables := []string{"kernel.audit_logs", "kernel.audit_logs_archive"}
	for _, age := range []string{"0 days", "3 years"} {
		exec(`insert into kernel.audit_logs (record_id, actor_profile_id, actor_email, user_email, user_name, ip_address, user_agent, action, resource, created_at)
			values ('erasure-actor', $1, 'a@example.test', 'a@example.test', 'Ann', '203.0.113.9', 'Firefox', 'erasure_it', 'erasure_it', now() - $2::text::interval)`, person, age)
		exec(`insert into kernel.audit_logs (record_id, action, resource, before_json, after_json, created_at)
			values ('erasure-comment', 'erasure_it', 'orbit_comments', $1::jsonb, jsonb_build_object('comment', $1::jsonb, 'reason', 'spam'), now() - $2::text::interval)`, comment, age)
	}
	exec(`select public.archive_audit_logs(365, 100000)`)

	role := pgx.Identifier{fmt.Sprintf("erasure_audit_%d", time.Now().UnixNano())}.Sanitize()
	exec(`create role ` + role + ` nosuperuser bypassrls`)
	exec(`grant usage on schema kernel, public to ` + role)
	exec(`grant select, insert, update, delete on ` + strings.Join(tables, ", ") + ` to ` + role)
	exec(`set local role ` + role)

	ran := 0
	for _, rule := range testPrivacyPlan(t).DeclaredErasureRules() {
		if !strings.HasPrefix(rule.Table, "kernel.audit_logs") {
			continue
		}
		tag, err := tx.Exec(e.ctx, rule.SQL, person)
		if err != nil || tag.RowsAffected() != 1 {
			t.Fatalf("%s.%s: %d rows, %v", rule.Table, rule.Column, tag.RowsAffected(), err)
		}
		ran++
	}
	if ran != 4 {
		t.Fatalf("ran %d rules, want the actor and the comment rule of each table", ran)
	}
	for _, table := range tables {
		var actor, reason string
		var left int
		if err := tx.QueryRow(e.ctx, `select
			(select actor_profile_id::text from `+table+` where record_id = 'erasure-actor'),
			(select after_json ->> 'reason' from `+table+` where record_id = 'erasure-comment'),
			(select count(*) from `+table+` t where record_id in ('erasure-actor', 'erasure-comment')
				and row_to_json(t)::text ~ 'a@example.test|Ann|203.0.113.9|Firefox|hello')`).Scan(&actor, &reason, &left); err != nil {
			t.Fatal(err)
		}
		if actor != person || reason != "spam" || left != 0 {
			t.Errorf("%s: actor %s, reason %q, %d rows still name the person", table, actor, reason, left)
		}
		for _, change := range []string{
			`delete from ` + table + ` where record_id = 'erasure-actor'`,
			`update ` + table + ` set action = 'nothing' where record_id = 'erasure-actor'`,
		} {
			nested, err := tx.Begin(e.ctx)
			if err != nil {
				t.Fatal(err)
			}
			_, err = nested.Exec(e.ctx, change)
			var pgErr *pgconn.PgError
			if !errors.As(err, &pgErr) || pgErr.Code != "42501" || !strings.HasPrefix(pgErr.Message, "audit log entries cannot be") {
				t.Errorf("%s: %v, want the append-only refusal", change, err)
			}
			if err := nested.Rollback(e.ctx); err != nil {
				t.Fatal(err)
			}
		}
	}
}
