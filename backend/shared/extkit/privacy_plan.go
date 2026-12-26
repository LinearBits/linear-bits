package extkit

// PrivacyErasureRule describes what account erasure does to a table owned by
// shared/extkit. Returned as plain strings so shared/extkit stays free of
// internal/ imports.
type PrivacyErasureRule struct {
	Table  string
	Column string
	Action string
}

// PrivacyExportQuery describes a portability read of a table owned by
// shared/extkit.
type PrivacyExportQuery struct {
	Key   string
	Table string
	SQL   string
}

// PrivacyPlanDecl is shared/extkit's account-data declaration for
// internal/app/privacyplan.
type PrivacyPlanDecl struct {
	Owner         string
	ErasureRules  []PrivacyErasureRule
	ExportQueries []PrivacyExportQuery
}

// PrivacyPlan declares the member data kept in tables owned by shared/extkit.
func PrivacyPlan() PrivacyPlanDecl {
	return PrivacyPlanDecl{
		Owner: "shared/extkit",
		ErasureRules: []PrivacyErasureRule{
			{Table: "platform.extension_account_storage", Column: "profile_id", Action: "delete"},
		},
		ExportQueries: []PrivacyExportQuery{
			{
				// Values extensions saved for them through host.accountStorage.
				Key: "extension_account_storage", Table: "platform.extension_account_storage",
				SQL: `select extension_id, key, value, updated_at
                from platform.extension_account_storage where profile_id = $1
                order by extension_id, key`,
			},
		},
	}
}
