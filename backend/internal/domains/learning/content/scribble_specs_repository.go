package content

import (
	"context"
	"encoding/json"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

type packDoodleSpec struct {
	raw      json.RawMessage
	code     string
	language string
}

func (r *Repository) contentPackDoodles(ctx context.Context, id string) (packDoodleSpec, error) {
	var spec packDoodleSpec
	err := r.db.Pool().QueryRow(ctx, `select p.extension_doodles, s.code, s.language
		from public.problems p join public.solutions s on s.problem_id = p.id and s.is_primary
		where p.id = $1 and p.extension_pack_id is not null and p.archived_at is null
		  and p.extension_doodles is not null`, id).Scan(&spec.raw, &spec.code, &spec.language)
	if database.IsNoRows(err) {
		return spec, nil
	}
	return spec, err
}
