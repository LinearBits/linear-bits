package profile

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

var erasureLearningRules = []privacy.ErasureRule{
	{Table: "public.problem_memory_cards", Column: "profile_id", Action: privacy.ErasureDelete},
	{Table: "public.learner_study_lists", Column: "profile_id", Action: privacy.ErasureDelete},
	{Table: "public.extension_account_storage", Column: "profile_id", Action: privacy.ErasureDelete},
	{Table: "kernel.users", Column: "pad_profile_id", Action: privacy.ErasureRetain,
		Reason: "The ERP's member accounts (unified kernel.users). The closure's ERP step " +
			"(ERPDetachHook, erp.Runtime.DetachPadProfile) deactivates and retires them and clears " +
			"this link under the ERP's row-level security; the accounts stay as the " +
			"authors of the business records they wrote."},
	{Table: "kernel.tenants", Column: "owner_profile_id", Action: privacy.ErasureScrub,
		SQL: `update kernel.tenants
   set owner_profile_id = null,
       name = case when tenant_type = 'personal' then 'Deleted Workspace' else name end,
       is_active = case when tenant_type = 'personal' then false else is_active end,
       deleted_at = case when tenant_type = 'personal' then coalesce(deleted_at, now()) else deleted_at end,
       updated_at = now()
 where owner_profile_id = $1`,
		Reason: "Personal or organization workspace tenant rows may retain accounting/ERP ledgers; " +
			"clearing owner_profile_id detaches ownership while anonymizing and deactivating personal workspaces."},
	{Table: "people.employees", Column: "profile_id", Action: privacy.ErasureScrub,
		Reason: "Employer HR record belongs to the organization under labor/payroll retention obligations; " +
			"clearing profile_id detaches the LinearBits profile link."},
	{Table: "people.employee_certifications", Column: "profile_id", Action: privacy.ErasureScrub,
		Reason: "Synced HR compliance certification record belongs to the employee record; " +
			"clearing profile_id detaches the personal profile link."},
	{Table: "crm_ops.customers", Column: "profile_id", Action: privacy.ErasureScrub,
		Reason: "Tenant CRM customer ledger stays for invoicing/accounting retention; " +
			"clearing profile_id detaches the personal profile link."},
	{Table: "public.study_events", Column: "profile_id", Action: privacy.ErasureDelete},
	{Table: "kernel.notifications", Column: "profile_id", Action: privacy.ErasureDelete},
	{Table: "kernel.notification_email_outbox", Column: "profile_id", Action: privacy.ErasureDelete},
	{Table: "kernel.notification_preferences", Column: "profile_id", Action: privacy.ErasureDelete},
	{Table: "public.product_engagement_events", Column: "profile_id", Action: privacy.ErasureDelete},
	{Table: "public.memory_house_tours", Column: "profile_id", Action: privacy.ErasureDelete},
	{Table: "public.learning_memory_decay_telemetry", Column: "profile_id", Action: privacy.ErasureDelete},
	{Table: "public.learning_memory_decay_alert_log", Column: "profile_id", Action: privacy.ErasureDelete},
	{Table: "public.study_group_passes", Column: "creator_id", Action: privacy.ErasureDelete,
		Reason: "The creator's cohort; deleting it cascades its memberships."},
	{Table: "public.study_group_members", Column: "profile_id", Action: privacy.ErasureDelete,
		Reason: "Their membership in a cohort created by someone else."},
	{Table: "public.terms_acceptances", Column: "profile_id", Action: privacy.ErasureDelete},
	{Table: "public.prep_plans", Column: "owner_profile_id", Action: privacy.ErasureDelete},
}
