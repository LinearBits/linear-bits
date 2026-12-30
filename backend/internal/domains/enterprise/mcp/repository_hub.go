package mcp

import (
	"context"
	"encoding/json"
	"log/slog"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/mcp"
)

// CreateExternalServer saves a user-configured external MCP server.
func (r *Repository) CreateExternalServer(ctx context.Context, profileID, name, endpointURL, authType string, secretEnc []byte, secretHint string, allowInCoach bool) (*ExternalServer, error) {
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	var s ExternalServer
	err = r.db.Pool().QueryRow(ctx, `
		INSERT INTO platform.mcp_external_servers
			(profile_id, name, endpoint_url, auth_type, secret_enc, secret_hint, allow_in_coach)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
		RETURNING id::text, name, endpoint_url, auth_type, secret_hint, enabled, allow_in_coach,
		          last_status, last_error, last_synced_at, created_at, updated_at`,
		pid, name, endpointURL, authType, secretEnc, secretHint, allowInCoach).
		Scan(&s.ID, &s.Name, &s.EndpointURL, &s.AuthType, &s.SecretHint, &s.Enabled, &s.AllowInCoach,
			&s.LastStatus, &s.LastError, &s.LastSyncedAt, &s.CreatedAt, &s.UpdatedAt)
	if err != nil {
		return nil, err
	}
	s.CachedTools = []mcp.RemoteTool{}
	s.CachedResources = []mcp.Resource{}
	s.CachedPrompts = []mcp.Prompt{}
	return &s, nil
}

func scanExternalServer(rows pgx.Rows) (externalServerWithSecret, error) {
	var rec externalServerWithSecret
	var toolsRaw, resRaw, promptsRaw, infoRaw []byte
	err := rows.Scan(
		&rec.ID, &rec.Name, &rec.EndpointURL, &rec.AuthType, &rec.SecretEnc, &rec.SecretHint,
		&rec.Enabled, &rec.AllowInCoach, &toolsRaw, &resRaw, &promptsRaw, &infoRaw,
		&rec.LastStatus, &rec.LastError, &rec.LastSyncedAt, &rec.CreatedAt, &rec.UpdatedAt,
	)
	if err != nil {
		return rec, err
	}
	rec.CachedTools = []mcp.RemoteTool{}
	rec.CachedResources = []mcp.Resource{}
	rec.CachedPrompts = []mcp.Prompt{}
	if len(toolsRaw) > 0 {
		if err := json.Unmarshal(toolsRaw, &rec.CachedTools); err != nil {
			slog.Warn("mcp: invalid cached_tools JSON", "server_id", rec.ID, "error", err)
		}
	}
	if len(resRaw) > 0 {
		if err := json.Unmarshal(resRaw, &rec.CachedResources); err != nil {
			slog.Warn("mcp: invalid cached_resources JSON", "server_id", rec.ID, "error", err)
		}
	}
	if len(promptsRaw) > 0 {
		if err := json.Unmarshal(promptsRaw, &rec.CachedPrompts); err != nil {
			slog.Warn("mcp: invalid cached_prompts JSON", "server_id", rec.ID, "error", err)
		}
	}
	if len(infoRaw) > 0 {
		if err := json.Unmarshal(infoRaw, &rec.ServerInfo); err != nil {
			slog.Warn("mcp: invalid server_info JSON", "server_id", rec.ID, "error", err)
		}
	}
	return rec, nil
}

// ListExternalServers lists all external MCP servers configured by profileID.
func (r *Repository) ListExternalServers(ctx context.Context, profileID string) ([]ExternalServer, error) {
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	rows, err := r.db.Pool().Query(ctx, `
		SELECT id::text, name, endpoint_url, auth_type, NULL::bytea AS secret_enc, secret_hint,
		       enabled, allow_in_coach, cached_tools, cached_resources, cached_prompts, server_info,
		       last_status, last_error, last_synced_at, created_at, updated_at
		FROM platform.mcp_external_servers
		WHERE profile_id = $1
		ORDER BY created_at DESC`, pid)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []ExternalServer{}
	for rows.Next() {
		rec, err := scanExternalServer(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, rec.ExternalServer)
	}
	return out, rows.Err()
}

// GetExternalServer loads one external server including its encrypted secret for outbound calls.
func (r *Repository) GetExternalServer(ctx context.Context, profileID, serverID string) (*externalServerWithSecret, error) {
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	sid, err := database.ParseUUID(serverID)
	if err != nil {
		return nil, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
		SELECT id::text, name, endpoint_url, auth_type, secret_enc, secret_hint,
		       enabled, allow_in_coach, cached_tools, cached_resources, cached_prompts, server_info,
		       last_status, last_error, last_synced_at, created_at, updated_at
		FROM platform.mcp_external_servers
		WHERE id = $1 AND profile_id = $2`, sid, pid)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	if !rows.Next() {
		return nil, rows.Err()
	}
	rec, err := scanExternalServer(rows)
	if err != nil {
		return nil, err
	}
	return &rec, nil
}

// ListEnabledCoachServers returns enabled servers marked allow_in_coach with their encrypted metadata.
func (r *Repository) ListEnabledCoachServers(ctx context.Context, profileID string) ([]externalServerWithSecret, error) {
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	rows, err := r.db.Pool().Query(ctx, `
		SELECT id::text, name, endpoint_url, auth_type, secret_enc, secret_hint,
		       enabled, allow_in_coach, cached_tools, cached_resources, cached_prompts, server_info,
		       last_status, last_error, last_synced_at, created_at, updated_at
		FROM platform.mcp_external_servers
		WHERE profile_id = $1 AND enabled AND allow_in_coach
		ORDER BY created_at DESC`, pid)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []externalServerWithSecret{}
	for rows.Next() {
		rec, err := scanExternalServer(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, rec)
	}
	return out, rows.Err()
}

// UpdateExternalServer toggles enabled/allowInCoach or updates name/endpoint/auth.
// A new endpoint drops the old one's cached tools, resources and prompts.
func (r *Repository) UpdateExternalServer(ctx context.Context, profileID, serverID string, name, endpointURL, authType *string, secretEnc []byte, secretHint *string, clearSecret bool, enabled, allowInCoach *bool) (bool, error) {
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return false, err
	}
	sid, err := database.ParseUUID(serverID)
	if err != nil {
		//nolint:nilerr // malformed server UUID affects no row
		return false, nil
	}
	tag, err := r.db.Pool().Exec(ctx, `
		UPDATE platform.mcp_external_servers
		SET name           = COALESCE($3, name),
		    endpoint_url   = COALESCE($4, endpoint_url),
		    cached_tools     = CASE WHEN $4 <> endpoint_url THEN '[]'::jsonb ELSE cached_tools END,
		    cached_resources = CASE WHEN $4 <> endpoint_url THEN '[]'::jsonb ELSE cached_resources END,
		    cached_prompts   = CASE WHEN $4 <> endpoint_url THEN '[]'::jsonb ELSE cached_prompts END,
		    server_info      = CASE WHEN $4 <> endpoint_url THEN '{}'::jsonb ELSE server_info END,
		    auth_type      = COALESCE($5, auth_type),
		    secret_enc     = CASE WHEN $6 THEN NULL WHEN $7::bytea IS NOT NULL THEN $7 ELSE secret_enc END,
		    secret_hint    = CASE WHEN $6 THEN '' ELSE COALESCE($8, secret_hint) END,
		    enabled        = COALESCE($9, enabled),
		    allow_in_coach = COALESCE($10, allow_in_coach),
		    updated_at     = now()
		WHERE id = $1 AND profile_id = $2`,
		sid, pid, name, endpointURL, authType, clearSecret, secretEnc, secretHint, enabled, allowInCoach)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

// RecordExternalServerError marks the last sync failed. The capabilities of the
// last good sync stay, so one failed attempt does not take a server's tools away.
func (r *Repository) RecordExternalServerError(ctx context.Context, profileID, serverID, errMsg string) error {
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	sid, err := database.ParseUUID(serverID)
	if err != nil {
		return err
	}
	_, err = r.db.Pool().Exec(ctx, `
		UPDATE platform.mcp_external_servers
		SET last_status = 'error', last_error = $3, updated_at = now()
		WHERE id = $1 AND profile_id = $2`, sid, pid, errMsg)
	return err
}

// UpdateExternalServerCache updates discovered capabilities and sync status.
func (r *Repository) UpdateExternalServerCache(ctx context.Context, profileID, serverID string, tools, resources, prompts, serverInfo json.RawMessage, status, errMsg string) error {
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	sid, err := database.ParseUUID(serverID)
	if err != nil {
		return err
	}
	if len(tools) == 0 {
		tools = json.RawMessage("[]")
	}
	if len(resources) == 0 {
		resources = json.RawMessage("[]")
	}
	if len(prompts) == 0 {
		prompts = json.RawMessage("[]")
	}
	if len(serverInfo) == 0 {
		serverInfo = json.RawMessage("{}")
	}
	_, err = r.db.Pool().Exec(ctx, `
		UPDATE platform.mcp_external_servers
		SET cached_tools     = $3,
		    cached_resources = $4,
		    cached_prompts   = $5,
		    server_info      = $6,
		    last_status      = $7,
		    last_error       = $8,
		    last_synced_at   = now(),
		    updated_at       = now()
		WHERE id = $1 AND profile_id = $2`,
		sid, pid, tools, resources, prompts, serverInfo, status, errMsg)
	return err
}

// DeleteExternalServer deletes an external MCP server owned by profileID.
func (r *Repository) DeleteExternalServer(ctx context.Context, profileID, serverID string) (bool, error) {
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return false, err
	}
	sid, err := database.ParseUUID(serverID)
	if err != nil {
		//nolint:nilerr // malformed server UUID affects no row
		return false, nil
	}
	tag, err := r.db.Pool().Exec(ctx, `
		DELETE FROM platform.mcp_external_servers
		WHERE id = $1 AND profile_id = $2`, sid, pid)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

// InsertAuditLog records one MCP invocation without storing arguments or payloads.
func (r *Repository) InsertAuditLog(ctx context.Context, profileID string, entry AuditEntry) error {
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	_, err = r.db.Pool().Exec(ctx, `
		INSERT INTO platform.mcp_audit_logs
			(profile_id, direction, actor_name, method, target, scope, ok, error_code, error_summary, duration_ms)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
		pid, entry.Direction, clampRunes(entry.ActorName, 80), clampRunes(entry.Method, 40),
		clampRunes(entry.Target, 200), clampRunes(entry.Scope, 40), entry.OK, entry.ErrorCode,
		clampRunes(entry.ErrorSummary, 240), entry.DurationMs)
	return err
}

// CountRecentAuditLogs counts up to limit recent MCP audit entries without
// transferring or decoding full audit log payloads.
func (r *Repository) CountRecentAuditLogs(ctx context.Context, profileID string, limit int) (int, error) {
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return 0, err
	}
	if limit <= 0 || limit > 100 {
		limit = 50
	}
	var count int
	err = r.db.Pool().QueryRow(ctx, `
		SELECT count(*)::int
		FROM (
			SELECT 1
			FROM platform.mcp_audit_logs
			WHERE profile_id = $1
			LIMIT $2
		) recent`, pid, limit).Scan(&count)
	return count, err
}

// ListAuditLogs lists recent MCP audit events for profileID.
func (r *Repository) ListAuditLogs(ctx context.Context, profileID string, limit int) ([]AuditEntry, error) {
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	if limit <= 0 || limit > 100 {
		limit = 50
	}
	rows, err := r.db.Pool().Query(ctx, `
		SELECT id::text, direction, actor_name, method, target, scope, ok, error_code, error_summary, duration_ms, created_at
		FROM platform.mcp_audit_logs
		WHERE profile_id = $1
		ORDER BY created_at DESC
		LIMIT $2`, pid, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []AuditEntry{}
	for rows.Next() {
		var e AuditEntry
		if err := rows.Scan(&e.ID, &e.Direction, &e.ActorName, &e.Method, &e.Target, &e.Scope, &e.OK, &e.ErrorCode, &e.ErrorSummary, &e.DurationMs, &e.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, e)
	}
	return out, rows.Err()
}
