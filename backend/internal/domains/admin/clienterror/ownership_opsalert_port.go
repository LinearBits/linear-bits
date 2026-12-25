package clienterror

import (
	"context"
	"time"
)

// ErrorReportSample carries the minimal fields opsalert joins against its own
// client_error_triage table.
type ErrorReportSample struct {
	Fingerprint string
	App         string
}

// RecentErrorReportSamples returns (fingerprint, app) for error reports
// received after since.
func (r *Repository) RecentErrorReportSamples(ctx context.Context, since time.Time) ([]ErrorReportSample, error) {
	rows, err := r.db.Pool().Query(ctx, `
select r.fingerprint, r.app
from platform.client_error_reports r
where r.received_at > $1`, since.UTC())
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]ErrorReportSample, 0)
	for rows.Next() {
		var s ErrorReportSample
		if err := rows.Scan(&s.Fingerprint, &s.App); err != nil {
			return nil, err
		}
		out = append(out, s)
	}
	return out, rows.Err()
}
