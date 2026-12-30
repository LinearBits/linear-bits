package database

import (
	"context"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/shared/migrate"
)

// privilegedMaintenanceFunctions are SECURITY DEFINER owner functions that
// archive/purge append-only audit logs, redact erased people, or hard-delete
// erased workspaces. Only the cross-tenant bypass role (and the schema owner)
// may execute them; the low-privilege runtime role never calls them.
var privilegedMaintenanceFunctions = []string{
	"erp.archive_audit_logs(integer, integer)",
	"erp.purge_audit_logs(integer, integer)",
	"erp.cleanup_old_audit_logs(integer)",
	"erp.erase_workspace_rows(uuid, text[], integer)",
	"erp.redact_erased_person(text, text[], text[], text[], text[])",
	"platform.archive_audit_logs(integer, integer)",
}

// ownerOnlyFunctions are internal SECURITY DEFINER helpers called only by
// owner-owned SECURITY DEFINER triggers. Neither the runtime role nor the
// cross-tenant bypass role may execute them directly.
var ownerOnlyFunctions = []string{
	"erp.check_published_revision_reference(text, jsonb)",
}

// noPublicExecuteFunctions must never remain executable by PUBLIC (which
// includes read-only backup roles), while runtime and bypass roles keep
// EXECUTE because SECURITY INVOKER triggers or app queries invoke them.
var noPublicExecuteFunctions = []string{
	"erp.workspace_is_being_erased(uuid)",
	"learn.award_if(uuid, text)",
	"learn.get_or_create_daily_challenge(date)",
	"learn.submit_daily_score(uuid, date, integer)",
	"learn.submit_match_result(text, text, text, jsonb, jsonb)",
	"learn.unlock_achievement(uuid, text)",
}

// EnsureRuntimeGrants re-applies least-privilege runtime grants for the
// optional runtime and RLS bypass roles referenced by runtimeDSN/bypassDSN
// after migrations run from the schema-owning role. Roles that are unset,
// match current_user, or do not exist in pg_roles are skipped cleanly.
func EnsureRuntimeGrants(ctx context.Context, ownerPool *pgxpool.Pool, runtimeDSN, bypassDSN string) error {
	if ownerPool == nil {
		return nil
	}
	var currentOwner string
	if err := ownerPool.QueryRow(ctx, `SELECT current_user`).Scan(&currentOwner); err != nil {
		return err
	}
	for _, entry := range []struct {
		dsn             string
		allowPrivileged bool
	}{
		{dsn: strings.TrimSpace(runtimeDSN), allowPrivileged: false},
		{dsn: strings.TrimSpace(bypassDSN), allowPrivileged: true},
	} {
		if entry.dsn == "" {
			continue
		}
		cfg, err := pgxpool.ParseConfig(entry.dsn)
		if err != nil || cfg.ConnConfig == nil {
			continue
		}
		role := strings.TrimSpace(cfg.ConnConfig.User)
		if role == "" || role == currentOwner {
			continue
		}
		var exists bool
		if err := ownerPool.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = $1)`, role).Scan(&exists); err != nil {
			return err
		}
		if !exists {
			continue
		}
		if err := grantRuntimeSchemaDMLWithOptions(ctx, ownerPool, role, entry.allowPrivileged); err != nil {
			return err
		}
	}
	return nil
}

// grantRuntimeSchemaDMLWithOptions grants least-privilege DML to a runtime role.
func grantRuntimeSchemaDMLWithOptions(ctx context.Context, ownerPool *pgxpool.Pool, runtimeRole string, allowPrivilegedMaintenance bool) error {
	runtimeRole = strings.TrimSpace(runtimeRole)
	if runtimeRole == "" {
		return nil
	}
	var currentOwner string
	if err := ownerPool.QueryRow(ctx, `SELECT current_user`).Scan(&currentOwner); err != nil {
		return err
	}
	if runtimeRole == currentOwner {
		return nil
	}
	rows, err := ownerPool.Query(ctx, `
		SELECT nspname FROM pg_namespace
		WHERE nspname NOT LIKE 'pg_%' AND nspname <> 'information_schema'
		  AND nspname !~ '^(v1_|legacy_|cutover($|_))'
		ORDER BY nspname`)
	if err != nil {
		return err
	}
	var schemas []string
	for rows.Next() {
		var ns string
		if err := rows.Scan(&ns); err != nil {
			rows.Close()
			return err
		}
		schemas = append(schemas, ns)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return err
	}
	rows.Close()

	roleIdent := pgx.Identifier{runtimeRole}.Sanitize()
	ownerIdent := pgx.Identifier{currentOwner}.Sanitize()
	for _, ns := range schemas {
		schemaIdent := pgx.Identifier{ns}.Sanitize()
		defaults := "ALTER DEFAULT PRIVILEGES FOR ROLE " + ownerIdent + " IN SCHEMA " + schemaIdent
		for _, stmt := range []string{
			"GRANT USAGE ON SCHEMA " + schemaIdent + " TO " + roleIdent,
			"GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA " + schemaIdent + " TO " + roleIdent,
			"GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA " + schemaIdent + " TO " + roleIdent,
			defaults + " GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO " + roleIdent,
			defaults + " GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO " + roleIdent,
			defaults + " GRANT EXECUTE ON FUNCTIONS TO " + roleIdent,
		} {
			if _, err := ownerPool.Exec(ctx, stmt); err != nil {
				return err
			}
		}
		// Grant EXECUTE only on functions owned by current_user (or a role it
		// belongs to) so superuser-owned extension functions such as
		// public.pg_stat_statements_reset never fail a NOSUPERUSER migration run.
		fnRows, err := ownerPool.Query(ctx, `
			SELECT p.oid::regprocedure::text
			  FROM pg_proc p
			  JOIN pg_namespace n ON n.oid = p.pronamespace
			 WHERE n.nspname = $1
			   AND p.prokind IN ('f', 'p', 'w')
			   AND pg_has_role(current_user, p.proowner, 'USAGE')
			 ORDER BY p.oid`, ns)
		if err != nil {
			return err
		}
		var fnSigs []string
		for fnRows.Next() {
			var sig string
			if err := fnRows.Scan(&sig); err != nil {
				fnRows.Close()
				return err
			}
			fnSigs = append(fnSigs, sig)
		}
		if err := fnRows.Err(); err != nil {
			fnRows.Close()
			return err
		}
		fnRows.Close()
		for _, sig := range fnSigs {
			if _, err := ownerPool.Exec(ctx, "GRANT EXECUTE ON FUNCTION "+sig+" TO "+roleIdent); err != nil {
				return err
			}
		}
	}
	// Never let the runtime role mutate the migration ledger or purge seed history.
	if err := migrate.RevokeLedgerWrites(ctx, ownerPool, runtimeRole); err != nil {
		return err
	}
	var seedRunsExists bool
	if err := ownerPool.QueryRow(ctx, `SELECT to_regclass('platform.seed_runs') IS NOT NULL`).Scan(&seedRunsExists); err != nil {
		return err
	}
	if seedRunsExists {
		if _, err := ownerPool.Exec(ctx, "REVOKE DELETE, TRUNCATE ON TABLE platform.seed_runs FROM "+roleIdent); err != nil {
			return err
		}
	}
	// Revoke write privileges from PUBLIC and runtime/bypass roles on any table
	// marked owner-write-only (via trigger trg_owner_write_only) without coupling
	// platform/database to another domain's table names.
	roRows, err := ownerPool.Query(ctx, `
		SELECT n.nspname, c.relname
		  FROM pg_class c
		  JOIN pg_namespace n ON n.oid = c.relnamespace
		 WHERE c.relkind IN ('r', 'p')
		   AND n.nspname NOT LIKE 'pg_%' AND n.nspname <> 'information_schema'
		   AND EXISTS (
		     SELECT 1 FROM pg_trigger t
		      WHERE t.tgrelid = c.oid AND NOT t.tgisinternal AND t.tgname = 'trg_owner_write_only'
		   )`)
	if err != nil {
		return err
	}
	var readOnlyTables [][2]string
	for roRows.Next() {
		var ns, tbl string
		if err := roRows.Scan(&ns, &tbl); err != nil {
			roRows.Close()
			return err
		}
		readOnlyTables = append(readOnlyTables, [2]string{ns, tbl})
	}
	if err := roRows.Err(); err != nil {
		roRows.Close()
		return err
	}
	roRows.Close()
	for _, nt := range readOnlyTables {
		tblIdent := pgx.Identifier{nt[0], nt[1]}.Sanitize()
		if _, err := ownerPool.Exec(ctx, "REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE "+tblIdent+" FROM PUBLIC, "+roleIdent); err != nil {
			return err
		}
	}
	for _, fnSig := range privilegedMaintenanceFunctions {
		var exists bool
		if err := ownerPool.QueryRow(ctx, `SELECT to_regprocedure($1) IS NOT NULL`, fnSig).Scan(&exists); err != nil {
			return err
		}
		if !exists {
			continue
		}
		// PostgreSQL grants EXECUTE to PUBLIC on every newly created function.
		// Always revoke from PUBLIC first so least-privilege revocations hold.
		if _, err := ownerPool.Exec(ctx, "REVOKE EXECUTE ON FUNCTION "+fnSig+" FROM PUBLIC"); err != nil {
			return err
		}
		if allowPrivilegedMaintenance {
			if _, err := ownerPool.Exec(ctx, "GRANT EXECUTE ON FUNCTION "+fnSig+" TO "+roleIdent); err != nil {
				return err
			}
		} else {
			if _, err := ownerPool.Exec(ctx, "REVOKE EXECUTE ON FUNCTION "+fnSig+" FROM "+roleIdent); err != nil {
				return err
			}
		}
	}
	for _, fnSig := range ownerOnlyFunctions {
		var exists bool
		if err := ownerPool.QueryRow(ctx, `SELECT to_regprocedure($1) IS NOT NULL`, fnSig).Scan(&exists); err != nil {
			return err
		}
		if !exists {
			continue
		}
		if _, err := ownerPool.Exec(ctx, "REVOKE EXECUTE ON FUNCTION "+fnSig+" FROM PUBLIC, "+roleIdent); err != nil {
			return err
		}
	}
	for _, fnSig := range noPublicExecuteFunctions {
		var exists bool
		if err := ownerPool.QueryRow(ctx, `SELECT to_regprocedure($1) IS NOT NULL`, fnSig).Scan(&exists); err != nil {
			return err
		}
		if !exists {
			continue
		}
		if _, err := ownerPool.Exec(ctx, "REVOKE EXECUTE ON FUNCTION "+fnSig+" FROM PUBLIC"); err != nil {
			return err
		}
	}
	return nil
}
