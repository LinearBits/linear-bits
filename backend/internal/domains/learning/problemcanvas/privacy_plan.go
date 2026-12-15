package problemcanvas

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

// PrivacyPlan is what account erasure and the portability export do with the
// member data in the tables this package owns. internal/app registers it in
// the account-data plan (internal/platform/privacy).
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "learning/problemcanvas",
		ErasureRules: []privacy.ErasureRule{
			{Table: "public.problem_canvas_versions", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "public.problem_canvases", Column: "profile_id", Action: privacy.ErasureDelete},
		},
		ExportQueries: []privacy.ExportQuery{
			{
				// Their study canvas for each problem. doc is their own work: the Yjs
				// state update the board loads, which the JSON encoder writes as
				// standard base64 (the same encoding the canvas API speaks).
				Key: "problem_canvases", Table: "public.problem_canvases",
				SQL: `select item_id, doc, created_at, updated_at, reset_at
		                from public.problem_canvases where profile_id = $1
		                order by updated_at desc`,
			},
			{
				Key: "problem_canvas_versions", Table: "public.problem_canvas_versions",
				SQL: `select item_id, canvas_updated_at, captured_at, doc
				        from public.problem_canvas_versions where profile_id=$1
				          and captured_at >= now() - interval '90 days' order by captured_at desc`,
			},
		},
	}
}
