package profile

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

var exportLearningStudyQueries = []privacy.ExportQuery{
	{
		Key: "terms_acceptances", Table: "public.terms_acceptances",
		SQL: `select version, accepted_at, surface from public.terms_acceptances
                where profile_id = $1 order by accepted_at desc`,
	},
}
