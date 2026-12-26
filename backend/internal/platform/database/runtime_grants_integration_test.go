//go:build integration

package database

import (
	"context"
	"fmt"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestRuntimeGrantsExcludeArchivesAndCoverFutureObjects(t *testing.T) {
	owner := scratchDatabase(t, "runtime_grants_test")
	ctx := context.Background()
	role := fmt.Sprintf("runtime_grants_%d", time.Now().UnixNano())
	ident := pgx.Identifier{role}.Sanitize()
	if _, err := owner.Exec(ctx, "CREATE ROLE "+ident+" LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD 'disposable-grant-test'"); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if _, err := owner.Exec(context.Background(), "DROP OWNED BY "+ident+"; DROP ROLE "+ident); err != nil {
			t.Errorf("remove test role: %v", err)
		}
	})
	if _, err := owner.Exec(ctx, `CREATE TABLE public.existing (value text);
CREATE SCHEMA legacy_public; CREATE TABLE legacy_public.archived (value text);
CREATE SCHEMA v1_public; CREATE TABLE v1_public.archived (value text);
CREATE SCHEMA v1_cutover; CREATE TABLE v1_cutover.log (value text);
CREATE SCHEMA cutover_metadata; CREATE TABLE cutover_metadata.audit (value text);`); err != nil {
		t.Fatal(err)
	}
	if err := grantRuntimeSchemaDML(ctx, owner, role); err != nil {
		t.Fatal(err)
	}
	if _, err := owner.Exec(ctx, `CREATE TABLE public.future (id bigserial, value text);
CREATE FUNCTION public.future_function() RETURNS bool LANGUAGE SQL AS 'SELECT true';
REVOKE EXECUTE ON FUNCTION public.future_function() FROM PUBLIC;`); err != nil {
		t.Fatal(err)
	}
	config := owner.Config().Copy()
	config.ConnConfig.User = role
	config.ConnConfig.Password = "disposable-grant-test"
	runtime, err := pgxpool.NewWithConfig(ctx, config)
	if err != nil {
		t.Fatal(err)
	}
	defer runtime.Close()
	var legacyOID, cutoverOID, v1OID, v1CutoverOID uint32
	if err := owner.QueryRow(ctx, `SELECT 'legacy_public.archived'::regclass::oid, 'cutover_metadata.audit'::regclass::oid,
  'v1_public.archived'::regclass::oid, 'v1_cutover.log'::regclass::oid`).Scan(&legacyOID, &cutoverOID, &v1OID, &v1CutoverOID); err != nil {
		t.Fatal(err)
	}
	var isolated bool
	if err := runtime.QueryRow(ctx, `SELECT
NOT has_table_privilege(current_user, $1::oid, 'SELECT')
AND NOT has_table_privilege(current_user, $2::oid, 'SELECT')
AND NOT has_table_privilege(current_user, $3::oid, 'SELECT')
AND NOT has_table_privilege(current_user, $4::oid, 'SELECT')
AND NOT has_schema_privilege(current_user, 'legacy_public', 'USAGE')
AND NOT has_schema_privilege(current_user, 'v1_public', 'USAGE')
AND NOT has_schema_privilege(current_user, 'v1_cutover', 'USAGE')
AND NOT has_schema_privilege(current_user, 'cutover_metadata', 'USAGE')`, legacyOID, cutoverOID, v1OID, v1CutoverOID).Scan(&isolated); err != nil || !isolated {
		t.Fatalf("archive isolation: isolated=%v error=%v", isolated, err)
	}
	if _, err := runtime.Exec(ctx, `INSERT INTO public.existing VALUES ('ready');
INSERT INTO public.future(value) VALUES ('ready'); UPDATE public.future SET value='saved';
DELETE FROM public.future WHERE value='saved';`); err != nil {
		t.Fatalf("existing and future table/sequence privileges: %v", err)
	}
	var callable bool
	if err := runtime.QueryRow(ctx, "SELECT public.future_function()").Scan(&callable); err != nil || !callable {
		t.Fatalf("future function privilege: callable=%v error=%v", callable, err)
	}
}
