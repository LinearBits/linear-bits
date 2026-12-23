package feedback

import (
	"context"

	"github.com/jackc/pgx/v5"
)

// ExportQuerier is the slice of pgxpool.Pool needed for portability export reads.
type ExportQuerier interface {
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
}

const exportSupportTicketsSQL = `
select f.id::text, f.reference, f.kind, f.status, f.subject, f.description,
       coalesce(f.resolution, ''), f.created_at,
       coalesce(
         (select json_agg(json_build_object(
             'author', case when x.author_role = 'operator' then 'support' else 'you' end,
             'body', x.body, 'at', x.created_at) order by x.created_at)
          from crm_ops.ticket_comments x
          where x.ticket_id = f.id
            and not coalesce(x.internal, false)
            and not coalesce(x.voided, false)
            and not coalesce(x.archived, false)), '[]'::json)
from crm_ops.tickets f
where f.ticket_origin = 'product_feedback'
  and f.reporter_profile_id = $1
order by f.created_at desc`

// ExportSupportTickets returns the person's own product-feedback reports with
// their public threads — internal staff notes, voided replies, and archived
// replies are excluded.
func ExportSupportTickets(ctx context.Context, q ExportQuerier, uid any) ([]map[string]any, error) {
	rows, err := q.Query(ctx, exportSupportTicketsSQL, uid)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]map[string]any, 0, 16)
	for rows.Next() {
		var (
			id, reference, kind, status, subject, message, resolution string
			createdAt                                                 any
			replies                                                   []byte
		)
		if err := rows.Scan(&id, &reference, &kind, &status, &subject, &message,
			&resolution, &createdAt, &replies); err != nil {
			return nil, err
		}
		row := map[string]any{
			"reference": reference, "kind": kind, "status": status,
			"subject": subject, "message": message, "created_at": createdAt,
			"replies": rawExportJSON(replies),
		}
		if resolution != "" {
			row["resolution"] = resolution
		}
		out = append(out, row)
	}
	return out, rows.Err()
}

type jsonExportRaw []byte

func (j jsonExportRaw) MarshalJSON() ([]byte, error) { return j, nil }

func rawExportJSON(b []byte) any {
	if len(b) == 0 {
		return nil
	}
	return jsonExportRaw(b)
}
