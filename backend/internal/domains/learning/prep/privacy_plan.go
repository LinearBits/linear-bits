package prep

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

// PrivacyPlan is what account erasure and the portability export do with the
// member data in tables owned by domains/learning/prep.
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "learning/prep",
		ErasureRules: []privacy.ErasureRule{
			{Table: "public.prep_plans", Column: "owner_profile_id", Action: privacy.ErasureDelete},
		},
		ExportQueries: []privacy.ExportQuery{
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
		},
	}
}
