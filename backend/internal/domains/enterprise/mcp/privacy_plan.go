package mcp

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "enterprise/mcp",
		ErasureRules: []privacy.ErasureRule{
			{Table: "public.mcp_oauth_codes", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "public.mcp_oauth_tokens", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "public.mcp_personal_tokens", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "public.mcp_external_servers", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "public.mcp_audit_logs", Column: "profile_id", Action: privacy.ErasureDelete},
		},
		ExportExempt: map[string]string{
			"public.mcp_oauth_codes":      "Single-use authorization codes and client verifier material.",
			"public.mcp_oauth_tokens":     "Access and refresh credentials issued to connected clients.",
			"public.mcp_personal_tokens":  "Personal access credentials and their verification material.",
			"public.mcp_external_servers": "Server endpoints, encrypted credentials and private server metadata.",
			"public.mcp_audit_logs":       "Security telemetry for tool and authorization activity.",
		},
	}
}
