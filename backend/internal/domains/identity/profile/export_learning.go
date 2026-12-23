package profile

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

var exportLearningStudyQueries = []privacy.ExportQuery{
	{
		// Values extensions saved for them through host.accountStorage.
		Key: "extension_account_storage", Table: "public.extension_account_storage",
		SQL: `select extension_id, key, value, updated_at
                from public.extension_account_storage where profile_id = $1
                order by extension_id, key`,
	},
	{
		Key: "memory_cards", Table: "public.problem_memory_cards",
		SQL: `select problem_id, personal_title, personal_body, personal_updated_at,
                     created_at, updated_at
                from public.problem_memory_cards where profile_id = $1
                order by updated_at desc`,
	},
	{
		Key: "terms_acceptances", Table: "public.terms_acceptances",
		SQL: `select version, accepted_at, surface from public.terms_acceptances
                where profile_id = $1 order by accepted_at desc`,
	},
	{
		Key: "prep_plans", Table: "public.prep_plans",
		SQL: `select p.title, p.notes, p.origin, p.created_at, p.updated_at,
                     p.archived_at, p.source_template_id,
                     coalesce((
                       select jsonb_agg(to_jsonb(i) order by i.position, i.item_id)
                       from (
                         select item_id, position, completed
                         from public.prep_plan_items where plan_id = p.id
                       ) i
                     ), '[]'::jsonb) as items
                from public.prep_plans p where p.owner_profile_id = $1
                order by p.created_at desc`,
	},
}

var exportLearningActivityQueries = []privacy.ExportQuery{}

var exportLearningGroupAndMailQueries = []privacy.ExportQuery{}

var exportLearningExempt = map[string]string{
	"billing.checkout_starts":          "Funnel telemetry: that a checkout session was opened, with no payment detail; the subscription history is exported.",
	"public.study_events":              "High-volume telemetry behind learning_progress and xp_events; the aggregates are exported instead.",
	"kernel.notifications":             "In-app notification inbox; underlying domain records are exported.",
	"kernel.notification_email_outbox": "Delivery log for mail already received.",
	"kernel.notification_preferences":  "Settings, carried by the settings block.",
	"public.memory_house_tours":        "Position in a guided sequence.",
}
