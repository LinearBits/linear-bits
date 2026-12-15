package profile

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

// ExtensionPrivacyPlans are the plans core declares for extension modules
// whose tables can hold rows in a binary built without the module, so account
// erasure and the export reach them either way. A loaded module that
// declares the same plan (app.PrivacyModule) registers it again as a no-op.
func ExtensionPrivacyPlans() []privacy.Plan {
	return []privacy.Plan{StudyJournalPrivacyPlan()}
}
