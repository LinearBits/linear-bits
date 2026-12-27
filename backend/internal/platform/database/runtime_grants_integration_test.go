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

func TestRuntimeTemplateWritesUsePrivateRevisionChecker(t *testing.T) {
	owner := scratchDatabase(t, "runtime_revision_test")
	ctx := context.Background()
	t.Setenv("PLATFORM_ADMIN_EMAIL", "owner@linearbits.com")
	if err := Migrate(ctx, owner); err != nil {
		t.Fatal(err)
	}
	role := fmt.Sprintf("runtime_revision_%d", time.Now().UnixNano())
	ident := pgx.Identifier{role}.Sanitize()
	if _, err := owner.Exec(ctx, "CREATE ROLE "+ident+" NOLOGIN"); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if _, err := owner.Exec(ctx, "DROP OWNED BY "+ident+"; DROP ROLE "+ident); err != nil {
			t.Error(err)
		}
	})
	if err := grantRuntimeSchemaDMLWithOptions(ctx, owner, role, false); err != nil {
		t.Fatal(err)
	}
	tx, err := owner.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, "SET LOCAL ROLE "+ident); err != nil {
		t.Fatal(err)
	}
	var directAccess bool
	if err := tx.QueryRow(ctx, "SELECT has_function_privilege('erp.check_published_revision_reference(text, jsonb)', 'EXECUTE')").Scan(&directAccess); err != nil {
		t.Fatal(err)
	}
	if directAccess {
		t.Fatal("runtime role can call the private revision checker directly")
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO erp.platform_logic_templates (id, logic_key, name)
		VALUES ('runtime-test', 'runtime-test', 'Test')
		ON CONFLICT (id) DO UPDATE SET name = excluded.name`); err != nil {
		t.Fatalf("runtime template write: %v", err)
	}
}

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
	if err := grantRuntimeSchemaDMLWithOptions(ctx, owner, role, false); err != nil {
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

func TestRuntimeGrantsRevokePrivilegedFunctionsAndOwnerPolicy(t *testing.T) {
	owner := scratchDatabase(t, "runtime_grants_priv_test")
	ctx := context.Background()
	role := fmt.Sprintf("runtime_priv_%d", time.Now().UnixNano())
	ident := pgx.Identifier{role}.Sanitize()
	if _, err := owner.Exec(ctx, "CREATE ROLE "+ident+" LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD 'disposable-grant-test'"); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if _, err := owner.Exec(context.Background(), "DROP OWNED BY "+ident+"; DROP ROLE "+ident); err != nil {
			t.Errorf("remove test role: %v", err)
		}
	})
	if _, err := owner.Exec(ctx, `
		CREATE SCHEMA IF NOT EXISTS identity;
		CREATE SCHEMA IF NOT EXISTS platform;
		CREATE SCHEMA IF NOT EXISTS erp;
		CREATE TABLE identity.platform_owner_policy (singleton boolean PRIMARY KEY DEFAULT true, owner_email text NOT NULL);
		INSERT INTO identity.platform_owner_policy (owner_email) VALUES ('owner@example.com');
		CREATE FUNCTION identity.enforce_owner_policy_write_role() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'pg_catalog', 'identity', 'pg_temp' AS $$
		BEGIN
			IF NOT pg_has_role(current_user, (SELECT relowner FROM pg_class WHERE oid = TG_RELID), 'USAGE') THEN
				RAISE EXCEPTION 'owner only' USING ERRCODE = 'insufficient_privilege';
			END IF;
			RETURN NULL;
		END $$;
		CREATE TRIGGER trg_owner_write_only BEFORE INSERT OR UPDATE OR DELETE OR TRUNCATE ON identity.platform_owner_policy FOR EACH STATEMENT EXECUTE FUNCTION identity.enforce_owner_policy_write_role();
		CREATE FUNCTION platform.archive_audit_logs(older_than_days integer, batch_size integer DEFAULT 1000) RETURNS integer LANGUAGE sql SECURITY DEFINER SET search_path TO 'pg_catalog', 'platform', 'pg_temp' AS 'SELECT 0';
		CREATE FUNCTION erp.archive_audit_logs(older_than_days integer, batch_size integer DEFAULT 1000) RETURNS integer LANGUAGE sql SECURITY DEFINER SET search_path TO 'pg_catalog', 'erp', 'pg_temp' AS 'SELECT 0';
		CREATE FUNCTION erp.purge_audit_logs(default_days integer, batch_size integer DEFAULT 1000) RETURNS integer LANGUAGE sql SECURITY DEFINER SET search_path TO 'pg_catalog', 'erp', 'pg_temp' AS 'SELECT 0';
		CREATE FUNCTION erp.cleanup_old_audit_logs(retention_days integer DEFAULT 2557) RETURNS integer LANGUAGE sql SECURITY DEFINER SET search_path TO 'pg_catalog', 'erp', 'pg_temp' AS 'SELECT 0';
		CREATE FUNCTION erp.erase_workspace_rows(workspace uuid, table_names text[], batch_size integer) RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path TO 'pg_catalog', 'erp', 'pg_temp' AS 'SELECT ''{}''::jsonb';
		CREATE FUNCTION erp.redact_erased_person(request text, row_ids text[], fields text[], names text[], accounts text[]) RETURNS bigint LANGUAGE sql SECURITY DEFINER SET search_path TO 'pg_catalog', 'erp', 'pg_temp' AS 'SELECT 0::bigint';
		CREATE FUNCTION erp.check_published_revision_reference(child_table text, child jsonb) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO 'pg_catalog', 'erp', 'pg_temp' AS 'SELECT';
		CREATE FUNCTION erp.workspace_is_being_erased(workspace uuid) RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path TO 'pg_catalog', 'erp', 'pg_temp' AS 'SELECT false';
	`); err != nil {
		t.Fatal(err)
	}
	bypassRole := fmt.Sprintf("bypass_priv_%d", time.Now().UnixNano())
	bypassIdent := pgx.Identifier{bypassRole}.Sanitize()
	if _, err := owner.Exec(ctx, "CREATE ROLE "+bypassIdent+" LOGIN NOSUPERUSER BYPASSRLS PASSWORD 'disposable-grant-test'"); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if _, err := owner.Exec(context.Background(), "DROP OWNED BY "+bypassIdent+"; DROP ROLE "+bypassIdent); err != nil {
			t.Errorf("remove bypass test role: %v", err)
		}
	})
	if err := grantRuntimeSchemaDMLWithOptions(ctx, owner, role, false); err != nil {
		t.Fatal(err)
	}
	if err := grantRuntimeSchemaDMLWithOptions(ctx, owner, bypassRole, true); err != nil {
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

	for _, fnSig := range privilegedMaintenanceFunctions {
		var canExec bool
		if err := runtime.QueryRow(ctx, `SELECT has_function_privilege(current_user, $1, 'EXECUTE')`, fnSig).Scan(&canExec); err != nil {
			t.Fatalf("check %s: %v", fnSig, err)
		}
		if canExec {
			t.Fatalf("runtime role MUST NOT have EXECUTE on %s", fnSig)
		}
	}
	for _, fnSig := range ownerOnlyFunctions {
		var runtimeExec, bypassExec, publicExec bool
		if err := owner.QueryRow(ctx, `SELECT
			has_function_privilege($1, $3, 'EXECUTE'),
			has_function_privilege($2, $3, 'EXECUTE'),
			has_function_privilege('public', $3, 'EXECUTE')`, role, bypassRole, fnSig).Scan(&runtimeExec, &bypassExec, &publicExec); err != nil {
			t.Fatalf("check %s: %v", fnSig, err)
		}
		if runtimeExec || bypassExec || publicExec {
			t.Fatalf("%s EXECUTE = (runtime=%v bypass=%v public=%v), want all false", fnSig, runtimeExec, bypassExec, publicExec)
		}
	}
	var erasedRuntimeExec, erasedBypassExec, erasedPublicExec bool
	if err := owner.QueryRow(ctx, `SELECT
		has_function_privilege($1, 'erp.workspace_is_being_erased(uuid)', 'EXECUTE'),
		has_function_privilege($2, 'erp.workspace_is_being_erased(uuid)', 'EXECUTE'),
		has_function_privilege('public', 'erp.workspace_is_being_erased(uuid)', 'EXECUTE')`, role, bypassRole).Scan(&erasedRuntimeExec, &erasedBypassExec, &erasedPublicExec); err != nil {
		t.Fatal(err)
	}
	if !erasedRuntimeExec || !erasedBypassExec || erasedPublicExec {
		t.Fatalf("erp.workspace_is_being_erased EXECUTE = (runtime=%v bypass=%v public=%v), want (true,true,false)",
			erasedRuntimeExec, erasedBypassExec, erasedPublicExec)
	}
	var canSelect, canInsert, canUpdate, canDelete, canTruncate bool
	if err := runtime.QueryRow(ctx, `SELECT
		has_table_privilege(current_user, 'identity.platform_owner_policy', 'SELECT'),
		has_table_privilege(current_user, 'identity.platform_owner_policy', 'INSERT'),
		has_table_privilege(current_user, 'identity.platform_owner_policy', 'UPDATE'),
		has_table_privilege(current_user, 'identity.platform_owner_policy', 'DELETE'),
		has_table_privilege(current_user, 'identity.platform_owner_policy', 'TRUNCATE')`).
		Scan(&canSelect, &canInsert, &canUpdate, &canDelete, &canTruncate); err != nil {
		t.Fatal(err)
	}
	if !canSelect || canInsert || canUpdate || canDelete || canTruncate {
		t.Fatalf("identity.platform_owner_policy privileges = (sel=%v ins=%v upd=%v del=%v trunc=%v), want (true,false,false,false,false)",
			canSelect, canInsert, canUpdate, canDelete, canTruncate)
	}
}
