package aispend

// PrivacyErasureRule describes what account erasure does to a table owned by
// shared/aispend. Returned as plain strings so shared/aispend stays free of
// internal/ imports.
type PrivacyErasureRule struct {
	Table  string
	Column string
	Action string
}

// PrivacyPlanDecl is shared/aispend's account-data declaration for
// internal/app/privacyplan.
type PrivacyPlanDecl struct {
	Owner        string
	ErasureRules []PrivacyErasureRule
	ExportExempt map[string]string
}

// PrivacyPlan declares the member data kept in tables owned by shared/aispend.
func PrivacyPlan() PrivacyPlanDecl {
	return PrivacyPlanDecl{
		Owner: "shared/aispend",
		ErasureRules: []PrivacyErasureRule{
			{Table: "platform.ai_account_spend_days", Column: "profile_id", Action: "delete"},
			{Table: "platform.ai_account_reservations", Column: "profile_id", Action: "delete"},
		},
		ExportExempt: map[string]string{
			"platform.ai_account_spend_days":   "Internal provider cost tally for the account's daily spend ceiling.",
			"platform.ai_account_reservations": "Internal idempotency ledger for in-flight AI daily spend reservations.",
		},
	}
}
