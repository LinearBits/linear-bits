package mcp

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

// PrivacyPlan is what account erasure and the portability export do with the
// member data in the tables this package owns. internal/app/privacyplan
// registers it in the account-data plan (internal/platform/privacy).
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "enterprise/mcp",
		ErasureRules: []privacy.ErasureRule{
			// Credentials and secrets first so interrupted erasure still revokes access.
			{Table: "platform.mcp_oauth_codes", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "platform.mcp_oauth_tokens", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "platform.mcp_personal_tokens", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "platform.mcp_external_servers", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "platform.mcp_audit_logs", Column: "profile_id", Action: privacy.ErasureDelete},
		},
		ExportQueries: []privacy.ExportQuery{
			{
				// Token hashes stay out; the connected-app grants themselves are portable.
				Key: "mcp_connected_apps", Table: "platform.mcp_oauth_tokens",
				SQL: `select client_id, scope, created_at, last_used_at, revoked_at
		                from platform.mcp_oauth_tokens where profile_id = $1
		                order by created_at`,
			},
			{
				// Token hash stays out; export only the token metadata and scopes.
				Key: "mcp_personal_tokens", Table: "platform.mcp_personal_tokens",
				SQL: `select name, token_prefix, scopes, expires_at, last_used_at, revoked_at, created_at
		                from platform.mcp_personal_tokens where profile_id = $1
		                order by created_at`,
			},
			{
				// Encrypted upstream credentials stay out; export only server metadata.
				Key: "mcp_external_servers", Table: "platform.mcp_external_servers",
				SQL: `select name, endpoint_url, auth_type, enabled, allow_in_coach, last_status, last_synced_at, created_at, updated_at
		                from platform.mcp_external_servers where profile_id = $1
		                order by created_at`,
			},
		},
		ExportExempt: map[string]string{
			"platform.mcp_oauth_codes": "Single-use OAuth authorization codes that expire in ten minutes; the grants they become are exported.",
			"platform.mcp_audit_logs":  "Operational invocation telemetry for MCP tool and resource calls.",
		},
	}
}
