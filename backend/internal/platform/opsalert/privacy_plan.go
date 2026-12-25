package opsalert

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

// PrivacyPlan is what account erasure does with operator attributions in
// tables owned by platform/opsalert.
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "platform/opsalert",
		ErasureRules: []privacy.ErasureRule{
			{Table: "platform.client_error_triage", Column: "updated_by", Action: privacy.ErasureScrub,
				Reason: "Operator attribution on a crash-group triage note."},
			{Table: "platform.ops_alert_events", Column: "acknowledged_by", Action: privacy.ErasureScrub,
				Reason: "Operator attribution on an acknowledged platform alert."},
		},
	}
}
